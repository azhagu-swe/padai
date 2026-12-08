import { exec } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { Hono } from 'hono';
import { and, asc, desc, eq } from 'drizzle-orm';
import { simpleGit } from 'simple-git';
import { z } from 'zod';
import { db } from '../db/index.js';
import { messages, workspaces } from '../db/schema.js';
import { formatZodValidationMessage, resolveRequestLocale, tServer } from '../i18n/index.js';
import { runOrchestration, type MessageArtifact } from '../services/orchestrator.js';
import { scanRepository } from '../services/scanner.js';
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

function hydrateWorkspace(row: typeof workspaces.$inferSelect) {
  return {
    ...row,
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
    db.update(workspaces)
      .set({
        techStack: JSON.stringify(scan.techStack),
        gitRemote: gitRemote ?? existing.gitRemote,
        lastOpenedAt: now,
      })
      .where(eq(workspaces.id, existing.id))
      .run();
    workspaceRow = db.select().from(workspaces).where(eq(workspaces.id, existing.id)).get()!;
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
  db.update(workspaces)
    .set({ techStack: JSON.stringify(scan.techStack) })
    .where(eq(workspaces.id, id))
    .run();
  const updated = db.select().from(workspaces).where(eq(workspaces.id, id)).get()!;
  return c.json({ workspace: hydrateWorkspace(updated), scan });
});

workspacesRouter.put('/:id/squad', async (c) => {
  const locale = resolveRequestLocale(c);
  const id = c.req.param('id');
  const existing = db.select().from(workspaces).where(eq(workspaces.id, id)).get();
  if (!existing) return c.json({ error: tServer(locale, 'errors.workspaceNotFound') }, 404);

  const body = await c.req.json();
  const parsed = squadSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: formatZodValidationMessage(locale, parsed.error) }, 400);

  db.update(workspaces)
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
    .run();

  const updated = db.select().from(workspaces).where(eq(workspaces.id, id)).get()!;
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
  const rows = db
    .select()
    .from(messages)
    .where(eq(messages.workspaceId, id))
    .orderBy(asc(messages.createdAt))
    .all();

  const filtered = channel ? rows.filter((r) => r.channel === channel) : rows;
  return c.json({ messages: filtered.map(hydrateMessage) });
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
  db.delete(messages).where(eq(messages.workspaceId, id)).run();
  db.delete(workspaces).where(eq(workspaces.id, id)).run();
  return c.json({ ok: true });
});
