import { exec } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { Hono } from 'hono';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { simpleGit } from 'simple-git';
import { z } from 'zod';
import { db } from '../db/index.js';
import { agents, messages, skills, workspaces } from '../db/schema.js';
import { formatZodValidationMessage, resolveRequestLocale, tServer } from '../i18n/index.js';
import { getFirstActiveCredential, PROVIDER_CATALOG } from '../services/ai-providers.js';
import { generateGreenfieldBundle } from '../services/bootstrapper.js';
import { runOrchestration, type MessageArtifact } from '../services/orchestrator.js';
import { scanRepository, scanWorkspace, type WorkspaceMode } from '../services/scanner.js';
import { hydrateAgent } from './agents.js';
import {
  buildWorkspaceFileTree,
  getGitBranchName,
  listLocalDirectories,
  readWorkspaceFile,
  workspaceWatchers,
  writeWorkspaceFile,
} from '../services/workspace-fs.js';
import { wsHub } from '../services/ws-hub.js';

const execAsync = promisify(exec);

const initSchema = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('local'),
    localPath: z.string().min(1),
  }),
  z.object({
    mode: z.literal('clone'),
    gitUrl: z.string().min(1),
    parentDir: z.string().min(1),
    folderName: z.string().optional(),
    cloneId: z.string().optional(),
  }),
]);

const squadSchema = z.object({
  squadAgentIds: z.array(z.string()).optional(),
  squadSkillIds: z.array(z.string()).optional(),
  agentModelOverrides: z.record(z.object({ provider: z.string(), model: z.string() })).optional(),
  safetyMode: z.enum(['ask', 'auto']).optional(),
  stage: z.number().int().min(1).max(4).optional(),
});

const suggestedAgentSchema = z.object({
  slug: z.string().min(1).max(60),
  name: z.string().min(1).max(80),
  role: z.string().min(1).max(120),
  rationale: z.string().default(''),
  systemPrompt: z.string().min(1),
  recommendedSkillSlugs: z.array(z.string()).default([]),
  selectedByDefault: z.boolean().default(true),
});

const greenfieldSchema = z.object({
  projectName: z.string().min(1).max(120),
  projectGoal: z.string().min(1).max(4000),
  preferredStack: z.string().max(400).optional(),
  targetUsers: z.string().max(400).optional(),
});

const applyFilesSchema = z.object({
  files: z
    .array(
      z.object({
        path: z.string().min(1).max(300),
        content: z.string(),
      }),
    )
    .min(1)
    .max(20),
});

const SLUG_COLORS: Record<string, string> = {
  thalaivan: '#F59E0B',
  'kavi-ui': '#38BDF8',
  'porul-api': '#10B981',
  kaval: '#F43F5E',
  'schema-guard': '#A855F7',
  'qa-sentinel': '#EC4899',
  'release-ops': '#14B8A6',
};

function hydrateWorkspace(row: typeof workspaces.$inferSelect) {
  return {
    ...row,
    mode: (row.mode || 'unscanned') as WorkspaceMode,
    repoProfileJson: row.repoProfileJson ?? null,
    bootstrappedAt: row.bootstrappedAt ?? null,
    techStack: JSON.parse(row.techStack || '[]') as string[],
    squadAgentIds: JSON.parse(row.squadAgentIds || '[]') as string[],
    squadSkillIds: JSON.parse(row.squadSkillIds || '[]') as string[],
    agentModelOverrides: JSON.parse(row.agentModelOverrides || '{}') as Record<
      string,
      { provider: string; model: string }
    >,
  };
}

function hydrateMessage(row: typeof messages.$inferSelect) {
  return {
    ...row,
    artifacts: JSON.parse(row.artifacts || '[]') as MessageArtifact[],
    tokenUsage: row.tokenUsage ? JSON.parse(row.tokenUsage) : null,
  };
}

function deriveRepoFolderName(gitUrl: string): string {
  const cleaned = gitUrl.trim().replace(/\/+$/, '').replace(/\.git$/i, '');
  const parts = cleaned.split(/[/:]/);
  return parts[parts.length - 1] || `repo-${Date.now()}`;
}

export const workspacesRouter = new Hono();

workspacesRouter.get('/', (c) => {
  const rows = db.select().from(workspaces).orderBy(desc(workspaces.lastOpenedAt)).all();
  return c.json({ workspaces: rows.map(hydrateWorkspace) });
});

workspacesRouter.get('/browse-dirs', (c) => {
  const locale = resolveRequestLocale(c);
  const target = c.req.query('path');
  try {
    return c.json(listLocalDirectories(target));
  } catch (err) {
    return c.json(
      { error: err instanceof Error ? err.message : tServer(locale, 'errors.dirListFailed') },
      400,
    );
  }
});

workspacesRouter.post('/init', async (c) => {
  const locale = resolveRequestLocale(c);
  const body = await c.req.json();
  const parsed = initSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: formatZodValidationMessage(locale, parsed.error) }, 400);

  let targetPath: string;
  let gitRemote: string | null = null;

  if (parsed.data.mode === 'local') {
    targetPath = path.resolve(parsed.data.localPath.trim());
    if (!fs.existsSync(targetPath) || !fs.statSync(targetPath).isDirectory()) {
      return c.json({ error: tServer(locale, 'errors.folderNotExist', { path: targetPath }) }, 400);
    }
  } else {
    const parent = path.resolve(parsed.data.parentDir.trim());
    if (!fs.existsSync(parent) || !fs.statSync(parent).isDirectory()) {
      return c.json({ error: tServer(locale, 'errors.parentDirNotExist', { path: parent }) }, 400);
    }
    const folder = parsed.data.folderName?.trim() || deriveRepoFolderName(parsed.data.gitUrl);
    targetPath = path.join(parent, folder);
    gitRemote = parsed.data.gitUrl.trim();
    const cloneId = parsed.data.cloneId || crypto.randomUUID();

    if (fs.existsSync(targetPath) && fs.readdirSync(targetPath).length > 0) {
      return c.json(
        { error: tServer(locale, 'errors.targetDirNotEmpty', { path: targetPath }) },
        400,
      );
    }

    try {
      const git = simpleGit({
        progress: ({ stage, progress, processed, total }) => {
          wsHub.broadcast({
            type: 'clone:progress',
            cloneId,
            stage,
            progress,
            message: tServer(locale, 'common.cloneProgress', { stage, progress, processed, total }),
          });
        },
      });
      await git.clone(gitRemote, targetPath, ['--progress']);
      wsHub.broadcast({
        type: 'clone:progress',
        cloneId,
        stage: 'complete',
        progress: 100,
        message: tServer(locale, 'common.cloneCompleted'),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : tServer(locale, 'errors.gitCloneFailed');
      wsHub.broadcast({ type: 'clone:error', cloneId, error: msg });
      return c.json({ error: msg }, 400);
    }
  }

  const scan = scanRepository(targetPath);
  const now = Date.now();
  const existing = db.select().from(workspaces).where(eq(workspaces.rootPath, scan.rootPath)).get();

  let workspaceRow: typeof workspaces.$inferSelect;
  if (existing) {
    workspaceRow = db
      .update(workspaces)
      .set({
        techStack: JSON.stringify(scan.techStack),
        mode: scan.profile.mode,
        repoProfileJson: JSON.stringify(scan.profile),
        gitRemote: gitRemote ?? existing.gitRemote,
        lastOpenedAt: now,
      })
      .where(eq(workspaces.id, existing.id))
      .returning()
      .get()!;
  } else {
    const id = `ws-${crypto.randomUUID().slice(0, 8)}`;
    workspaceRow = {
      id,
      name: scan.repoName,
      rootPath: scan.rootPath,
      gitRemote,
      techStack: JSON.stringify(scan.techStack),
      squadAgentIds: JSON.stringify(scan.recommendedAgentIds),
      squadSkillIds: JSON.stringify(scan.recommendedSkillIds),
      agentModelOverrides: '{}',
      safetyMode: 'ask',
      stage: 2,
      mode: scan.profile.mode,
      repoProfileJson: JSON.stringify(scan.profile),
      bootstrappedAt: null,
      lastOpenedAt: now,
      createdAt: now,
    };
    db.insert(workspaces).values(workspaceRow).run();
  }

  workspaceWatchers.ensureWatching(workspaceRow.id, workspaceRow.rootPath, (event, relPath) => {
    wsHub.broadcast({
      type: 'fs:changed',
      workspaceId: workspaceRow.id,
      event,
      path: relPath,
    });
  });

  return c.json({ workspace: hydrateWorkspace(workspaceRow), scan });
});

workspacesRouter.get('/:id', (c) => {
  const locale = resolveRequestLocale(c);
  const id = c.req.param('id');
  const row = db.select().from(workspaces).where(eq(workspaces.id, id)).get();
  if (!row) return c.json({ error: tServer(locale, 'errors.workspaceNotFound') }, 404);

  db.update(workspaces).set({ lastOpenedAt: Date.now() }).where(eq(workspaces.id, id)).run();

  let scan = null;
  if (fs.existsSync(row.rootPath)) {
    scan = scanRepository(row.rootPath);
    workspaceWatchers.ensureWatching(row.id, row.rootPath, (event, relPath) => {
      wsHub.broadcast({
        type: 'fs:changed',
        workspaceId: row.id,
        event,
        path: relPath,
      });
    });
  }

  return c.json({ workspace: hydrateWorkspace(row), scan });
});

workspacesRouter.post('/:id/rescan', (c) => {
  const locale = resolveRequestLocale(c);
  const id = c.req.param('id');
  const row = db.select().from(workspaces).where(eq(workspaces.id, id)).get();
  if (!row) return c.json({ error: tServer(locale, 'errors.workspaceNotFound') }, 404);

  const scan = scanRepository(row.rootPath);
  const updated = db
    .update(workspaces)
    .set({
      techStack: JSON.stringify(scan.techStack),
      mode: scan.profile.mode,
      repoProfileJson: JSON.stringify(scan.profile),
    })
    .where(eq(workspaces.id, id))
    .returning()
    .get()!;
  return c.json({ workspace: hydrateWorkspace(updated), scan });
});

workspacesRouter.post('/:id/scan', async (c) => {
  const locale = resolveRequestLocale(c);
  const id = c.req.param('id');
  const row = db.select().from(workspaces).where(eq(workspaces.id, id)).get();
  if (!row) return c.json({ error: tServer(locale, 'errors.workspaceNotFound') }, 404);

  if (!fs.existsSync(row.rootPath) || !fs.statSync(row.rootPath).isDirectory()) {
    return c.json({ error: tServer(locale, 'errors.folderNotExist', { path: row.rootPath }) }, 400);
  }

  const result = await scanWorkspace(row.rootPath, { refineWithLlm: true });
  const updated = db
    .update(workspaces)
    .set({
      mode: result.profile.mode,
      repoProfileJson: JSON.stringify(result.profile),
      techStack: JSON.stringify(result.scan.techStack),
    })
    .where(eq(workspaces.id, id))
    .returning()
    .get()!;

  return c.json({
    profile: result.profile,
    suggestedAgents: result.suggestedAgents,
    workspace: hydrateWorkspace(updated),
  });
});

workspacesRouter.post('/:id/bootstrap/agents', async (c) => {
  const locale = resolveRequestLocale(c);
  const id = c.req.param('id');
  const existing = db.select().from(workspaces).where(eq(workspaces.id, id)).get();
  if (!existing) return c.json({ error: tServer(locale, 'errors.workspaceNotFound') }, 404);

  const body = await c.req.json();
  const parsed = z.object({ agents: z.array(suggestedAgentSchema).min(1) }).safeParse(body);
  if (!parsed.success) return c.json({ error: formatZodValidationMessage(locale, parsed.error) }, 400);

  const now = Date.now();
  const activeCred = getFirstActiveCredential();
  const defaultProvider = activeCred?.provider ?? 'anthropic';
  const defaultModel =
    activeCred?.defaultModel || PROVIDER_CATALOG[defaultProvider].defaultModel;

  const result = db.transaction((tx) => {
    const allSkills = tx.select().from(skills).all();
    const skillBySlug = new Map(allSkills.map((s) => [s.slug, s.id]));

    // Replace previous auto-generated agents for this workspace cleanly
    tx.delete(agents)
      .where(and(eq(agents.workspaceId, id), eq(agents.isAutoGenerated, 1)))
      .run();

    const createdRows: Array<typeof agents.$inferSelect> = [];
    const squadSkillSet = new Set<string>();

    for (const item of parsed.data.agents) {
      const resolvedSkillIds = item.recommendedSkillSlugs
        .map((slug) => skillBySlug.get(slug))
        .filter((sid): sid is string => Boolean(sid));
      for (const sid of resolvedSkillIds) squadSkillSet.add(sid);

      const agentRow: typeof agents.$inferSelect = {
        id: `agent-${crypto.randomUUID().slice(0, 8)}`,
        name: item.name.trim(),
        roleTitle: item.role.trim(),
        avatarColor: SLUG_COLORS[item.slug] || '#A855F7',
        systemPrompt: item.systemPrompt.trim(),
        defaultProvider,
        defaultModel,
        skillIds: JSON.stringify(resolvedSkillIds),
        workspaceId: id,
        isAutoGenerated: 1,
        rationale: item.rationale.trim() || null,
        isBuiltin: 0,
        createdAt: now,
        updatedAt: now,
      };
      tx.insert(agents).values(agentRow).run();
      createdRows.push(agentRow);
    }

    // Preserve any non-builtin, non-auto-generated custom agents currently in the squad
    const prevIds = JSON.parse(existing.squadAgentIds || '[]') as string[];
    const customSquadIds =
      prevIds.length > 0
        ? tx
            .select({ id: agents.id })
            .from(agents)
            .where(
              and(
                inArray(agents.id, prevIds),
                eq(agents.isBuiltin, 0),
                eq(agents.isAutoGenerated, 0),
              ),
            )
            .all()
            .map((r) => r.id)
        : [];

    const nextSquadIds = Array.from(
      new Set([...createdRows.map((a) => a.id), ...customSquadIds]),
    );
    const nextSkillIds =
      squadSkillSet.size > 0
        ? Array.from(squadSkillSet)
        : (JSON.parse(existing.squadSkillIds || '[]') as string[]);

    const updatedWs = tx
      .update(workspaces)
      .set({
        squadAgentIds: JSON.stringify(nextSquadIds),
        squadSkillIds: JSON.stringify(nextSkillIds),
        bootstrappedAt: now,
        lastOpenedAt: now,
      })
      .where(eq(workspaces.id, id))
      .returning()
      .get()!;

    return {
      agents: createdRows.map(hydrateAgent),
      workspace: hydrateWorkspace(updatedWs),
    };
  });

  return c.json(result, 201);
});

workspacesRouter.post('/:id/bootstrap/greenfield', async (c) => {
  const locale = resolveRequestLocale(c);
  const id = c.req.param('id');
  const existing = db.select().from(workspaces).where(eq(workspaces.id, id)).get();
  if (!existing) return c.json({ error: tServer(locale, 'errors.workspaceNotFound') }, 404);

  const body = await c.req.json();
  const parsed = greenfieldSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: formatZodValidationMessage(locale, parsed.error) }, 400);

  const bundle = await generateGreenfieldBundle({
    workspaceName: existing.name,
    projectName: parsed.data.projectName.trim(),
    projectGoal: parsed.data.projectGoal.trim(),
    preferredStack: parsed.data.preferredStack?.trim(),
    targetUsers: parsed.data.targetUsers?.trim(),
  });

  if (existing.mode === 'unscanned') {
    db.update(workspaces).set({ mode: 'greenfield' }).where(eq(workspaces.id, id)).run();
  }

  return c.json(bundle);
});

workspacesRouter.post('/:id/files/apply', async (c) => {
  const locale = resolveRequestLocale(c);
  const id = c.req.param('id');
  const ws = db.select().from(workspaces).where(eq(workspaces.id, id)).get();
  if (!ws) return c.json({ error: tServer(locale, 'errors.workspaceNotFound') }, 404);

  const body = await c.req.json();
  const parsed = applyFilesSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: formatZodValidationMessage(locale, parsed.error) }, 400);

  const writtenPaths: string[] = [];
  try {
    for (const file of parsed.data.files) {
      writeWorkspaceFile(ws.rootPath, file.path, file.content);
      writtenPaths.push(file.path);
    }
  } catch (err) {
    return c.json(
      { error: err instanceof Error ? err.message : tServer(locale, 'errors.fileReadFailed') },
      400,
    );
  }

  return c.json({ ok: true, writtenPaths });
});

workspacesRouter.put('/:id/squad', async (c) => {
  const locale = resolveRequestLocale(c);
  const id = c.req.param('id');
  const existing = db.select().from(workspaces).where(eq(workspaces.id, id)).get();
  if (!existing) return c.json({ error: tServer(locale, 'errors.workspaceNotFound') }, 404);

  const body = await c.req.json();
  const parsed = squadSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: formatZodValidationMessage(locale, parsed.error) }, 400);

  const updated = db
    .update(workspaces)
    .set({
      squadAgentIds: parsed.data.squadAgentIds
        ? JSON.stringify(parsed.data.squadAgentIds)
        : existing.squadAgentIds,
      squadSkillIds: parsed.data.squadSkillIds
        ? JSON.stringify(parsed.data.squadSkillIds)
        : existing.squadSkillIds,
      agentModelOverrides: parsed.data.agentModelOverrides
        ? JSON.stringify(parsed.data.agentModelOverrides)
        : existing.agentModelOverrides,
      safetyMode: parsed.data.safetyMode ?? existing.safetyMode,
      stage: parsed.data.stage ?? existing.stage,
      lastOpenedAt: Date.now(),
    })
    .where(eq(workspaces.id, id))
    .returning()
    .get()!;

  return c.json({ workspace: hydrateWorkspace(updated) });
});

workspacesRouter.get('/:id/files', async (c) => {
  const locale = resolveRequestLocale(c);
  const id = c.req.param('id');
  const row = db.select().from(workspaces).where(eq(workspaces.id, id)).get();
  if (!row) return c.json({ error: tServer(locale, 'errors.workspaceNotFound') }, 404);
  if (!fs.existsSync(row.rootPath)) return c.json({ tree: [], branch: null });

  const [tree, branch] = await Promise.all([
    buildWorkspaceFileTree(row.rootPath),
    getGitBranchName(row.rootPath),
  ]);
  return c.json({ tree, branch });
});

workspacesRouter.get('/:id/file', (c) => {
  const locale = resolveRequestLocale(c);
  const id = c.req.param('id');
  const relPath = c.req.query('path') || '';
  const row = db.select().from(workspaces).where(eq(workspaces.id, id)).get();
  if (!row) return c.json({ error: tServer(locale, 'errors.workspaceNotFound') }, 404);

  try {
    const content = readWorkspaceFile(row.rootPath, relPath, locale);
    return c.json({ path: relPath, content });
  } catch (err) {
    return c.json(
      { error: err instanceof Error ? err.message : tServer(locale, 'errors.fileReadFailed') },
      400,
    );
  }
});

workspacesRouter.get('/:id/messages', (c) => {
  const id = c.req.param('id');
  const channel = c.req.query('channel');
  const condition = channel
    ? and(eq(messages.workspaceId, id), eq(messages.channel, channel))
    : eq(messages.workspaceId, id);
  const rows = db
    .select()
    .from(messages)
    .where(condition)
    .orderBy(asc(messages.createdAt))
    .all();

  return c.json({ messages: rows.map(hydrateMessage) });
});

workspacesRouter.delete('/:id/messages', (c) => {
  const locale = resolveRequestLocale(c);
  const id = c.req.param('id');
  const channel = c.req.query('channel');
  const existing = db.select().from(workspaces).where(eq(workspaces.id, id)).get();
  if (!existing) return c.json({ error: tServer(locale, 'errors.workspaceNotFound') }, 404);

  const condition = channel
    ? and(eq(messages.workspaceId, id), eq(messages.channel, channel))
    : eq(messages.workspaceId, id);
  const info = db.delete(messages).where(condition).run();
  return c.json({ ok: true, deleted: info.changes });
});

workspacesRouter.post('/:id/chat', async (c) => {
  const locale = resolveRequestLocale(c);
  const id = c.req.param('id');
  const body = await c.req.json();
  const parsed = z
    .object({
      channel: z.string().min(1).default('squad-group'),
      prompt: z.string().min(1),
    })
    .safeParse(body);

  if (!parsed.success) return c.json({ error: formatZodValidationMessage(locale, parsed.error) }, 400);

  // Fire orchestration asynchronously so HTTP returns promptly and WebSocket streams deltas
  void runOrchestration({
    workspaceId: id,
    channel: parsed.data.channel,
    prompt: parsed.data.prompt,
    locale,
  });

  return c.json({ ok: true, accepted: true }, 202);
});

workspacesRouter.post('/:id/artifacts/diff', async (c) => {
  const locale = resolveRequestLocale(c);
  const id = c.req.param('id');
  const ws = db.select().from(workspaces).where(eq(workspaces.id, id)).get();
  if (!ws) return c.json({ error: tServer(locale, 'errors.workspaceNotFound') }, 404);

  const body = await c.req.json();
  const parsed = z
    .object({
      messageId: z.string().min(1),
      artifactId: z.string().min(1),
      action: z.enum(['accept', 'reject']),
    })
    .safeParse(body);
  if (!parsed.success) return c.json({ error: formatZodValidationMessage(locale, parsed.error) }, 400);

  const msg = db.select().from(messages).where(eq(messages.id, parsed.data.messageId)).get();
  if (!msg) return c.json({ error: tServer(locale, 'errors.messageNotFound') }, 404);

  const artifacts = JSON.parse(msg.artifacts || '[]') as MessageArtifact[];
  const target = artifacts.find((a) => a.id === parsed.data.artifactId && a.kind === 'diff');
  if (!target || target.kind !== 'diff') {
    return c.json({ error: tServer(locale, 'errors.diffArtifactNotFound') }, 404);
  }

  if (parsed.data.action === 'accept') {
    writeWorkspaceFile(ws.rootPath, target.filePath, target.newContent);
    target.status = 'accepted';
  } else {
    target.status = 'rejected';
  }

  db.update(messages)
    .set({ artifacts: JSON.stringify(artifacts) })
    .where(eq(messages.id, msg.id))
    .run();

  return c.json({ ok: true, artifact: target });
});

workspacesRouter.post('/:id/artifacts/terminal', async (c) => {
  const locale = resolveRequestLocale(c);
  const id = c.req.param('id');
  const ws = db.select().from(workspaces).where(eq(workspaces.id, id)).get();
  if (!ws) return c.json({ error: tServer(locale, 'errors.workspaceNotFound') }, 404);

  const body = await c.req.json();
  const parsed = z
    .object({
      messageId: z.string().min(1),
      artifactId: z.string().min(1),
      action: z.enum(['run', 'skip']),
    })
    .safeParse(body);
  if (!parsed.success) return c.json({ error: formatZodValidationMessage(locale, parsed.error) }, 400);

  const msg = db.select().from(messages).where(eq(messages.id, parsed.data.messageId)).get();
  if (!msg) return c.json({ error: tServer(locale, 'errors.messageNotFound') }, 404);

  const artifacts = JSON.parse(msg.artifacts || '[]') as MessageArtifact[];
  const target = artifacts.find((a) => a.id === parsed.data.artifactId && a.kind === 'terminal');
  if (!target || target.kind !== 'terminal') {
    return c.json({ error: tServer(locale, 'errors.terminalArtifactNotFound') }, 404);
  }

  if (parsed.data.action === 'skip') {
    target.status = 'skipped';
  } else {
    target.status = 'ran';
    try {
      const { stdout, stderr } = await execAsync(target.command, {
        cwd: ws.rootPath,
        timeout: 30_000,
        maxBuffer: 1024 * 512,
      });
      target.output = [stdout, stderr].filter(Boolean).join('\n').trim() || tServer(locale, 'common.noOutput');
      target.exitCode = 0;
    } catch (err: unknown) {
      const execErr = err as { stdout?: string; stderr?: string; code?: number; message?: string };
      target.output =
        [execErr.stdout, execErr.stderr, execErr.message].filter(Boolean).join('\n').trim() ||
        tServer(locale, 'common.commandFailed');
      target.exitCode = typeof execErr.code === 'number' ? execErr.code : 1;
    }
  }

  db.update(messages)
    .set({ artifacts: JSON.stringify(artifacts) })
    .where(eq(messages.id, msg.id))
    .run();

  return c.json({ ok: true, artifact: target });
});

workspacesRouter.delete('/:id', (c) => {
  const id = c.req.param('id');
  db.delete(agents).where(eq(agents.workspaceId, id)).run();
  db.delete(messages).where(eq(messages.workspaceId, id)).run();
  db.delete(workspaces).where(eq(workspaces.id, id)).run();
  return c.json({ ok: true });
});
