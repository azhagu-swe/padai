import crypto from 'node:crypto';
import { Hono } from 'hono';
import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.js';
import { agents } from '../db/schema.js';
import { formatZodValidationMessage, resolveRequestLocale, tServer } from '../i18n/index.js';

const agentSchema = z.object({
  name: z.string().min(1).max(80),
  roleTitle: z.string().min(1).max(120),
  avatarColor: z.string().min(4).max(20).default('#F59E0B'),
  systemPrompt: z.string().min(1),
  defaultProvider: z.enum(['anthropic', 'google', 'openai', 'ollama']).default('anthropic'),
  defaultModel: z.string().min(1).default('claude-sonnet-4-20250514'),
  skillIds: z.array(z.string()).default([]),
});

function hydrateAgent(row: typeof agents.$inferSelect) {
  return {
    ...row,
    skillIds: JSON.parse(row.skillIds || '[]') as string[],
    isBuiltin: Boolean(row.isBuiltin),
  };
}

export const agentsRouter = new Hono();

agentsRouter.get('/', (c) => {
  const q = (c.req.query('q') || '').trim().toLowerCase();
  const rows = db.select().from(agents).orderBy(desc(agents.isBuiltin), agents.createdAt).all();
  const hydrated = rows.map(hydrateAgent);
  const filtered = q
    ? hydrated.filter(
        (a) =>
          a.name.toLowerCase().includes(q) ||
          a.roleTitle.toLowerCase().includes(q) ||
          a.defaultProvider.toLowerCase().includes(q),
      )
    : hydrated;
  return c.json({ agents: filtered });
});

agentsRouter.post('/', async (c) => {
  const locale = resolveRequestLocale(c);
  const body = await c.req.json();
  const parsed = agentSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: formatZodValidationMessage(locale, parsed.error) }, 400);

  const now = Date.now();
  const id = `agent-${crypto.randomUUID().slice(0, 8)}`;
  const row = {
    id,
    name: parsed.data.name.trim(),
    roleTitle: parsed.data.roleTitle.trim(),
    avatarColor: parsed.data.avatarColor,
    systemPrompt: parsed.data.systemPrompt,
    defaultProvider: parsed.data.defaultProvider,
    defaultModel: parsed.data.defaultModel,
    skillIds: JSON.stringify(parsed.data.skillIds),
    isBuiltin: 0,
    createdAt: now,
    updatedAt: now,
  };
  db.insert(agents).values(row).run();
  return c.json({ agent: hydrateAgent(row) }, 201);
});

agentsRouter.post('/:id/duplicate', (c) => {
  const locale = resolveRequestLocale(c);
  const id = c.req.param('id');
  const existing = db.select().from(agents).where(eq(agents.id, id)).get();
  if (!existing) return c.json({ error: tServer(locale, 'errors.agentNotFound') }, 404);

  const now = Date.now();
  const newId = `agent-${crypto.randomUUID().slice(0, 8)}`;
  const row = {
    ...existing,
    id: newId,
    name: `${existing.name} Copy`,
    isBuiltin: 0,
    createdAt: now,
    updatedAt: now,
  };
  db.insert(agents).values(row).run();
  return c.json({ agent: hydrateAgent(row) }, 201);
});

agentsRouter.put('/:id', async (c) => {
  const locale = resolveRequestLocale(c);
  const id = c.req.param('id');
  const existing = db.select().from(agents).where(eq(agents.id, id)).get();
  if (!existing) return c.json({ error: tServer(locale, 'errors.agentNotFound') }, 404);

  const body = await c.req.json();
  const parsed = agentSchema.partial().safeParse(body);
  if (!parsed.success) return c.json({ error: formatZodValidationMessage(locale, parsed.error) }, 400);

  const updated = {
    name: parsed.data.name?.trim() ?? existing.name,
    roleTitle: parsed.data.roleTitle?.trim() ?? existing.roleTitle,
    avatarColor: parsed.data.avatarColor ?? existing.avatarColor,
    systemPrompt: parsed.data.systemPrompt ?? existing.systemPrompt,
    defaultProvider: parsed.data.defaultProvider ?? existing.defaultProvider,
    defaultModel: parsed.data.defaultModel ?? existing.defaultModel,
    skillIds: parsed.data.skillIds ? JSON.stringify(parsed.data.skillIds) : existing.skillIds,
    updatedAt: Date.now(),
  };

  db.update(agents).set(updated).where(eq(agents.id, id)).run();
  const row = db.select().from(agents).where(eq(agents.id, id)).get()!;
  return c.json({ agent: hydrateAgent(row) });
});

agentsRouter.delete('/:id', (c) => {
  const locale = resolveRequestLocale(c);
  const id = c.req.param('id');
  const existing = db.select().from(agents).where(eq(agents.id, id)).get();
  if (!existing) return c.json({ error: tServer(locale, 'errors.agentNotFound') }, 404);
  db.delete(agents).where(eq(agents.id, id)).run();
  return c.json({ ok: true });
});
