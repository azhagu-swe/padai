import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { streamText, tool, type CoreMessage } from 'ai';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.js';
import { agents, messages, skills, workspaces } from '../db/schema.js';
import { tServer, type ServerLocale } from '../i18n/index.js';
import {
  createLanguageModel,
  getCredentialForProvider,
  PROVIDER_CATALOG,
  type ProviderId,
} from './ai-providers.js';
import {
  buildWorkspaceFileTree,
  readWorkspaceFile,
  resolveSafeWorkspacePath,
  searchWorkspaceFiles,
  writeWorkspaceFile,
  type FileTreeNode,
} from './workspace-fs.js';
import { wsHub } from './ws-hub.js';

export interface DiffArtifact {
  kind: 'diff';
  id: string;
  filePath: string;
  summary: string;
  oldContent: string;
  newContent: string;
  status: 'pending' | 'accepted' | 'rejected';
}

export interface TerminalArtifact {
  kind: 'terminal';
  id: string;
  command: string;
  reason: string;
  status: 'pending' | 'ran' | 'skipped';
  output?: string;
  exitCode?: number;
}

export type MessageArtifact = DiffArtifact | TerminalArtifact;

interface AgentRow {
  id: string;
  name: string;
  roleTitle: string;
  avatarColor: string;
  systemPrompt: string;
  defaultProvider: string;
  defaultModel: string;
  skillIds: string;
}

function parseJsonArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function saveAndBroadcastMessage(input: {
  workspaceId: string;
  channel: string;
  senderType: 'user' | 'agent' | 'system' | 'handoff';
  agentId?: string | null;
  agentName?: string | null;
  agentColor?: string | null;
  content: string;
  artifacts?: MessageArtifact[];
  tokenUsage?: Record<string, unknown> | null;
}) {
  const id = crypto.randomUUID();
  const createdAt = Date.now();
  const row = {
    id,
    workspaceId: input.workspaceId,
    channel: input.channel,
    senderType: input.senderType,
    agentId: input.agentId ?? null,
    agentName: input.agentName ?? null,
    agentColor: input.agentColor ?? null,
    content: input.content,
    artifacts: JSON.stringify(input.artifacts ?? []),
    tokenUsage: input.tokenUsage ? JSON.stringify(input.tokenUsage) : null,
    createdAt,
  };
  db.insert(messages).values(row).run();

  const hydrated = {
    ...row,
    artifacts: input.artifacts ?? [],
    tokenUsage: input.tokenUsage ?? null,
  };
  wsHub.broadcast({
    type: 'chat:message',
    workspaceId: input.workspaceId,
    channel: input.channel,
    message: hydrated,
  });
  return hydrated;
}

function resolveAgentModel(
  agent: AgentRow,
  overrides: Record<string, { provider?: string; model?: string }>,
): { provider: ProviderId; modelId: string } {
  const override = overrides[agent.id];
  const provider = ((override?.provider || agent.defaultProvider || 'anthropic') as ProviderId);
  const catalog = PROVIDER_CATALOG[provider] || PROVIDER_CATALOG.anthropic;
  const modelId = override?.model || agent.defaultModel || catalog.defaultModel;

  // If the chosen provider has a saved credential, use it; otherwise fall back to any configured provider
  if (getCredentialForProvider(provider)) {
    return { provider, modelId };
  }
  const fallbackOrder: ProviderId[] = ['anthropic', 'google', 'openai', 'ollama'];
  for (const p of fallbackOrder) {
    const cred = getCredentialForProvider(p);
    if (cred) {
      return { provider: p, modelId: cred.defaultModel || PROVIDER_CATALOG[p].defaultModel };
    }
  }
  return { provider, modelId };
}

const UI_INTENT_RE = /(ui|react|css|tailwind|component|page|button|theme|frontend|layout|responsive)/i;
const BACKEND_INTENT_RE = /(api|server|db|sqlite|drizzle|auth|endpoint|backend|route|schema|socket|docker)/i;
const QA_INTENT_RE = /(test|vitest|pytest|security|audit|review|bug|fix|lint|check|verify)/i;
const BUILD_INTENT_RE = /(build|create|implement|add|refactor|feature)/i;
const mentionRegexCache = new Map<string, RegExp>();

function getMentionRegex(name: string): RegExp {
  let re = mentionRegexCache.get(name);
  if (!re) {
    re = new RegExp(`@${name}\\b`, 'i');
    if (mentionRegexCache.size >= 64) mentionRegexCache.clear();
    mentionRegexCache.set(name, re);
  }
  return re;
}

function selectSquadSequence(
  prompt: string,
  squadAgents: AgentRow[],
  channel: string,
): AgentRow[] {
  if (channel !== 'squad-group') {
    const channelLower = channel.toLowerCase();
    const direct = squadAgents.find(
      (a) => a.id === channel || `@${a.name.toLowerCase()}` === channelLower,
    );
    return direct ? [direct] : squadAgents.slice(0, 1);
  }

  // Check explicit @mentions
  const mentioned = squadAgents.filter((a) => getMentionRegex(a.name).test(prompt));
  if (mentioned.length > 0) return mentioned;

  const lower = prompt.toLowerCase();
  const byName = new Map<string, AgentRow>();
  for (const a of squadAgents) {
    const key = a.name.toLowerCase();
    if (!byName.has(key)) byName.set(key, a);
  }

  const chosen: AgentRow[] = [];
  const chosenSet = new Set<AgentRow>();
  const addUnique = (agent?: AgentRow) => {
    if (agent && !chosenSet.has(agent)) {
      chosenSet.add(agent);
      chosen.push(agent);
    }
  };

  addUnique(byName.get('thalaivan') ?? squadAgents[0]);

  if (UI_INTENT_RE.test(lower)) addUnique(byName.get('kavi'));
  if (BACKEND_INTENT_RE.test(lower)) addUnique(byName.get('porul'));
  if (QA_INTENT_RE.test(lower)) addUnique(byName.get('kaval'));

  // For broad build requests, engage architect + relevant builder(s) up to 2-3 agents
  if (chosen.length === 1 && BUILD_INTENT_RE.test(lower)) {
    for (const candidate of squadAgents) {
      if (chosen.length >= 3) break;
      addUnique(candidate);
    }
  }

  return chosen.slice(0, 3);
}

async function runOfflineAssistTurn(params: {
  workspaceId: string;
  rootPath: string;
  safetyMode: 'ask' | 'auto';
  channel: string;
  userPrompt: string;
  priorHandoffContext: string;
  agent: AgentRow;
  activeSkillIds: string[];
  overrides: Record<string, { provider?: string; model?: string }>;
  repoSummary: string;
  tree: FileTreeNode[];
  locale: ServerLocale;
}): Promise<{ text: string }> {
  const { workspaceId, rootPath, channel, agent, userPrompt, repoSummary, tree, locale } = params;
  const streamMsgId = crypto.randomUUID();

  wsHub.broadcast({
    type: 'agent:status',
    workspaceId,
    agentId: agent.id,
    agentName: agent.name,
    status: 'thinking',
  });

  try {
    const filePaths: string[] = [];
    for (const n of tree) {
      if (filePaths.length >= 8) break;
      if (n.type === 'dir') {
        for (const c of n.children || []) {
          filePaths.push(c.path);
          if (filePaths.length >= 8) break;
        }
      } else {
        filePaths.push(n.path);
      }
    }

    const artifacts: MessageArtifact[] = [];
    const lower = userPrompt.toLowerCase();

    if (/(test|status|git|lint|build|check|run)/i.test(lower)) {
      artifacts.push({
        kind: 'terminal',
        id: crypto.randomUUID(),
        command: fs.existsSync(path.join(rootPath, '.git')) ? 'git status --short' : 'dir',
        reason: tServer(locale, 'orchestrator.offlineTerminalReason', {
          name: agent.name,
          role: agent.roleTitle,
        }),
        status: 'pending',
      });
    }

    if (/(readme|doc|note|todo|create|sample|diff)/i.test(lower)) {
      const targetRel = 'PADAI_NOTES.md';
      let oldContent = '';
      try {
        const resolved = resolveSafeWorkspacePath(rootPath, targetRel, locale);
        if (fs.existsSync(resolved)) oldContent = fs.readFileSync(resolved, 'utf8');
      } catch {
        // ignore
      }
      const newContent = `# PadAI Workspace Notes\n\n- Reviewed by: **${agent.name}** (${agent.roleTitle})\n- Prompt: ${userPrompt}\n- Context: ${repoSummary}\n`;
      let status: DiffArtifact['status'] = 'pending';
      if (params.safetyMode === 'auto') {
        writeWorkspaceFile(rootPath, targetRel, newContent);
        status = 'accepted';
      }
      artifacts.push({
        kind: 'diff',
        id: crypto.randomUUID(),
        filePath: targetRel,
        summary: tServer(locale, 'orchestrator.offlineDiffSummary', { name: agent.name }),
        oldContent,
        newContent,
        status,
      });
    }

    const filesList =
      filePaths.length > 0
        ? filePaths.map((f) => `\`${f}\``).join(', ')
        : tServer(locale, 'orchestrator.offlineEmptyDir');
    const reply = `${tServer(locale, 'orchestrator.offlineHeader')}

${tServer(locale, 'orchestrator.offlineReviewed', {
  name: agent.name,
  role: agent.roleTitle,
  repo: path.basename(rootPath),
})}
- ${repoSummary}
- ${tServer(locale, 'orchestrator.offlineSampleFiles', { files: filesList })}

${tServer(locale, 'orchestrator.offlineFooter')}`;

    wsHub.broadcast({
      type: 'chat:chunk',
      workspaceId,
      channel,
      messageId: streamMsgId,
      agentId: agent.id,
      agentName: agent.name,
      agentColor: agent.avatarColor,
      delta: reply,
    });

    saveAndBroadcastMessage({
      workspaceId,
      channel,
      senderType: 'agent',
      agentId: agent.id,
      agentName: agent.name,
      agentColor: agent.avatarColor,
      content: reply,
      artifacts,
      tokenUsage: {
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        model: 'local-workspace-assist',
        provider: 'offline',
      },
    });

    return { text: reply };
  } finally {
    wsHub.broadcast({
      type: 'agent:status',
      workspaceId,
      agentId: agent.id,
      agentName: agent.name,
      status: 'idle',
    });
  }
}

async function runSingleAgentTurn(params: {
  workspaceId: string;
  rootPath: string;
  safetyMode: 'ask' | 'auto';
  channel: string;
  userPrompt: string;
  priorHandoffContext: string;
  agent: AgentRow;
  activeSkillIds: string[];
  overrides: Record<string, { provider?: string; model?: string }>;
  repoSummary: string;
  tree: FileTreeNode[];
  locale: ServerLocale;
}): Promise<{ text: string }> {
  const { workspaceId, rootPath, safetyMode, channel, agent, activeSkillIds, overrides, locale } = params;
  const { provider, modelId } = resolveAgentModel(agent, overrides);
  const cred = getCredentialForProvider(provider);

  if (!cred) {
    return runOfflineAssistTurn(params);
  }

  const agentSkillIds = Array.from(new Set([...parseJsonArray(agent.skillIds), ...activeSkillIds]));
  const skillRows =
    agentSkillIds.length > 0
      ? db.select().from(skills).where(inArray(skills.id, agentSkillIds)).all()
      : [];

  const skillsPrompt = skillRows
    .map((s) => `### Skill: ${s.name}\n${s.instructionsMd}`)
    .join('\n\n');

  let agentGuide = '';
  try {
    const agentsMdPath = path.join(rootPath, 'AGENTS.md');
    if (fs.existsSync(agentsMdPath)) {
      agentGuide = fs.readFileSync(agentsMdPath, 'utf8').slice(0, 6000);
    }
  } catch {
    // Ignore unreadable AGENTS.md
  }

  const system = `${agent.systemPrompt}

You are working inside the PadAI local-first workspace at: ${rootPath}
Safety mode: ${safetyMode === 'auto' ? 'Auto-Apply (edits written immediately)' : 'Ask Before Editing Files (edits create interactive Diff Cards for user approval)'}.

Repository Context:
${params.repoSummary}

${agentGuide ? `Agent-Native Repository Guide (AGENTS.md):\n${agentGuide}\n` : ''}${skillsPrompt ? `Active Engineering Skills:\n${skillsPrompt}` : ''}

Instructions:
- Use \`list_files\`, \`search_code\`, and \`read_file\` to inspect real repository files before proposing changes.
- When proposing code changes, always call \`propose_file_edit\` with the complete updated file content so PadAI renders a clean unified/split Diff Card.
- When a shell command (tests, lint, build) should be run, call \`propose_terminal_command\`.
- Be concise, accurate, and grounded in what you read.`;

  // Load recent conversation history for this channel (excluding current turn's pending user prompt)
  const recentRows = db
    .select()
    .from(messages)
    .where(and(eq(messages.workspaceId, workspaceId), eq(messages.channel, channel)))
    .orderBy(desc(messages.createdAt))
    .limit(15)
    .all()
    .reverse();

  const historyMessages: CoreMessage[] = [];
  // Drop the most recent user message if it matches the just-persisted prompt so we append finalPrompt cleanly
  const priorRows =
    recentRows.length > 0 &&
    recentRows[recentRows.length - 1].senderType === 'user' &&
    recentRows[recentRows.length - 1].content === params.userPrompt
      ? recentRows.slice(0, -1)
      : recentRows;

  for (const r of priorRows.slice(-12)) {
    if (r.senderType === 'user') {
      historyMessages.push({ role: 'user', content: r.content.slice(0, 4000) });
    } else if (r.senderType === 'agent') {
      const prefix = r.agentName ? `[${r.agentName}]: ` : '';
      historyMessages.push({ role: 'assistant', content: `${prefix}${r.content}`.slice(0, 4000) });
    }
  }

  const finalTurnPrompt = params.priorHandoffContext
    ? `User Request:\n${params.userPrompt}\n\nPrior Squad Context:\n${params.priorHandoffContext}`
    : params.userPrompt;

  const artifacts: MessageArtifact[] = [];
  const streamMsgId = crypto.randomUUID();

  wsHub.broadcast({
    type: 'agent:status',
    workspaceId,
    agentId: agent.id,
    agentName: agent.name,
    status: 'thinking',
  });

  try {
    const model = createLanguageModel(provider, modelId, cred.secret, cred.baseUrl);
    const result = streamText({
      model,
      system,
      messages: [...historyMessages, { role: 'user', content: finalTurnPrompt }],
      maxSteps: 6,
      tools: {
        list_files: tool({
          description: 'List files in the workspace repository tree.',
          parameters: z.object({}),
          execute: async () => {
            const tree = await buildWorkspaceFileTree(rootPath, 3);
            return JSON.stringify(tree).slice(0, 12000);
          },
        }),
        search_code: tool({
          description: 'Search for literal text across repository source files.',
          parameters: z.object({
            query: z.string().min(1).describe('Case-insensitive substring to search for'),
          }),
          execute: async ({ query }) => {
            const matches = searchWorkspaceFiles(rootPath, query, 40);
            if (matches.length === 0) return `No matches found for "${query}".`;
            return matches.map((m) => `${m.file}:${m.line}: ${m.text}`).join('\n');
          },
        }),
        read_file: tool({
          description: 'Read a file inside the workspace repository.',
          parameters: z.object({
            filePath: z.string().describe('Relative path from workspace root'),
          }),
          execute: async ({ filePath }) => {
            try {
              return readWorkspaceFile(rootPath, filePath);
            } catch (err) {
              return `Error reading ${filePath}: ${err instanceof Error ? err.message : String(err)}`;
            }
          },
        }),
        propose_file_edit: tool({
          description: 'Propose creating or editing a file in the workspace. Generates an interactive Code Diff Card.',
          parameters: z.object({
            filePath: z.string().describe('Relative path from workspace root'),
            summary: z.string().describe('Short summary of the change'),
            newContent: z.string().describe('Complete new file contents'),
          }),
          execute: async ({ filePath, summary, newContent }) => {
            wsHub.broadcast({
              type: 'agent:status',
              workspaceId,
              agentId: agent.id,
              agentName: agent.name,
              status: 'coding',
            });

            let oldContent = '';
            try {
              const resolved = resolveSafeWorkspacePath(rootPath, filePath);
              if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
                oldContent = fs.readFileSync(resolved, 'utf8');
              }
            } catch (err) {
              return `Invalid path: ${err instanceof Error ? err.message : String(err)}`;
            }

            let status: DiffArtifact['status'] = 'pending';
            if (safetyMode === 'auto') {
              writeWorkspaceFile(rootPath, filePath, newContent);
              status = 'accepted';
            }

            const artifact: DiffArtifact = {
              kind: 'diff',
              id: crypto.randomUUID(),
              filePath,
              summary,
              oldContent,
              newContent,
              status,
            };
            artifacts.push(artifact);
            return `Proposed edit for ${filePath} (${status}).`;
          },
        }),
        propose_terminal_command: tool({
          description: 'Propose a terminal command for the user to run in the workspace.',
          parameters: z.object({
            command: z.string().describe('Shell command to run'),
            reason: z.string().describe('Why this command should be executed'),
          }),
          execute: async ({ command, reason }) => {
            const artifact: TerminalArtifact = {
              kind: 'terminal',
              id: crypto.randomUUID(),
              command,
              reason,
              status: 'pending',
            };
            artifacts.push(artifact);
            return `Proposed terminal command: ${command}`;
          },
        }),
      },
    });

    let fullText = '';
    for await (const delta of result.textStream) {
      fullText += delta;
      wsHub.broadcast({
        type: 'chat:chunk',
        workspaceId,
        channel,
        messageId: streamMsgId,
        agentId: agent.id,
        agentName: agent.name,
        agentColor: agent.avatarColor,
        delta,
      });
    }

    const usage = await result.usage;
    const tokenUsage = {
      promptTokens: usage?.promptTokens ?? 0,
      completionTokens: usage?.completionTokens ?? 0,
      totalTokens: usage?.totalTokens ?? 0,
      model: modelId,
      provider,
    };

    const content =
      fullText.trim() ||
      (artifacts.length > 0
        ? tServer(locale, 'common.preparedProposals')
        : tServer(locale, 'common.done'));
    saveAndBroadcastMessage({
      workspaceId,
      channel,
      senderType: 'agent',
      agentId: agent.id,
      agentName: agent.name,
      agentColor: agent.avatarColor,
      content,
      artifacts,
      tokenUsage,
    });

    return { text: content };
  } catch (err) {
    const errorMsg = tServer(locale, 'orchestrator.agentError', {
      name: agent.name,
      provider,
      model: modelId,
      error: err instanceof Error ? err.message : String(err),
    });
    saveAndBroadcastMessage({
      workspaceId,
      channel,
      senderType: 'agent',
      agentId: agent.id,
      agentName: agent.name,
      agentColor: agent.avatarColor,
      content: errorMsg,
    });
    return { text: errorMsg };
  } finally {
    wsHub.broadcast({
      type: 'agent:status',
      workspaceId,
      agentId: agent.id,
      agentName: agent.name,
      status: 'idle',
    });
  }
}

export async function runOrchestration(params: {
  workspaceId: string;
  channel: string;
  prompt: string;
  locale?: ServerLocale;
}): Promise<void> {
  const locale: ServerLocale = params.locale ?? 'en';
  const ws = db.select().from(workspaces).where(eq(workspaces.id, params.workspaceId)).get();
  if (!ws) throw new Error(tServer(locale, 'errors.workspaceNotFound'));

  // Persist user message immediately
  saveAndBroadcastMessage({
    workspaceId: ws.id,
    channel: params.channel,
    senderType: 'user',
    content: params.prompt,
  });

  const squadAgentIds = parseJsonArray(ws.squadAgentIds);
  const squadAgents =
    squadAgentIds.length > 0
      ? db.select().from(agents).where(inArray(agents.id, squadAgentIds)).all()
      : db.select().from(agents).all();

  if (squadAgents.length === 0) {
    saveAndBroadcastMessage({
      workspaceId: ws.id,
      channel: params.channel,
      senderType: 'system',
      content: tServer(locale, 'orchestrator.noAgentsAssigned'),
    });
    return;
  }

  const overrides = (() => {
    try {
      return JSON.parse(ws.agentModelOverrides || '{}') as Record<string, { provider?: string; model?: string }>;
    } catch {
      return {};
    }
  })();

  const activeSkillIds = parseJsonArray(ws.squadSkillIds);
  const techStack = parseJsonArray(ws.techStack);
  const tree = await buildWorkspaceFileTree(ws.rootPath, 2);
  const topEntries = tree.map((n) => `${n.type === 'dir' ? '[dir]' : '[file]'} ${n.path}`).join(', ');
  const repoSummary = `Repo: ${ws.name} | Stack: ${techStack.join(', ') || 'General'} | Top-level: ${topEntries || '(empty)'}`;

  const sequence = selectSquadSequence(params.prompt, squadAgents, params.channel);
  let handoffContext = '';

  for (let i = 0; i < sequence.length; i++) {
    const agent = sequence[i];
    if (i > 0) {
      const prev = sequence[i - 1];
      saveAndBroadcastMessage({
        workspaceId: ws.id,
        channel: params.channel,
        senderType: 'handoff',
        agentId: agent.id,
        agentName: agent.name,
        agentColor: agent.avatarColor,
        content: tServer(locale, 'orchestrator.handoffBanner', {
          from: prev.name,
          to: agent.name,
          role: agent.roleTitle,
        }),
      });
    }

    const res = await runSingleAgentTurn({
      workspaceId: ws.id,
      rootPath: ws.rootPath,
      safetyMode: ws.safetyMode === 'auto' ? 'auto' : 'ask',
      channel: params.channel,
      userPrompt: params.prompt,
      priorHandoffContext: handoffContext,
      agent,
      activeSkillIds,
      overrides,
      repoSummary,
      tree,
      locale,
    });

    handoffContext += `\n[${agent.name} (${agent.roleTitle})]: ${res.text.slice(0, 1200)}\n`;
  }
}
