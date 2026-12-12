import crypto from 'node:crypto';
import { Hono } from 'hono';
import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.js';
import { prompts } from '../db/schema.js';
import { formatZodValidationMessage, resolveRequestLocale, tServer } from '../i18n/index.js';

const promptSchema = z.object({
  title: z.string().min(1).max(120),
  slug: z.string().min(1).max(120).optional(),
  category: z.string().min(1).max(60).default('architecture'),
  description: z.string().min(1).max(500),
  content: z.string().min(1),
  tags: z.array(z.string()).default([]),
});

function toSlug(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || `prompt-${Date.now()}`
  );
}

function hydratePrompt(row: typeof prompts.$inferSelect) {
  return {
    ...row,
    tags: JSON.parse(row.tags || '[]') as string[],
    isBuiltin: Boolean(row.isBuiltin),
  };
}

export const promptsRouter = new Hono();

promptsRouter.get('/', (c) => {
  const q = (c.req.query('q') || '').trim().toLowerCase();
  const category = (c.req.query('category') || '').trim().toLowerCase();
  const rows = db.select().from(prompts).orderBy(desc(prompts.isBuiltin), prompts.title).all();

  const hasCatFilter = Boolean(category && category !== 'all');
  const out = [];
  for (const row of rows) {
    if (hasCatFilter && row.category.toLowerCase() !== category) continue;
    if (q) {
      const textHit =
        row.title.toLowerCase().includes(q) ||
        row.slug.toLowerCase().includes(q) ||
        row.description.toLowerCase().includes(q) ||
        row.content.toLowerCase().includes(q);
      if (!textHit) {
        const parsedTags = JSON.parse(row.tags || '[]') as string[];
        if (!parsedTags.some((t) => t.toLowerCase().includes(q))) continue;
        out.push({ ...row, tags: parsedTags, isBuiltin: Boolean(row.isBuiltin) });
        continue;
      }
    }
    out.push(hydratePrompt(row));
  }

  return c.json({ prompts: out });
});

promptsRouter.post('/', async (c) => {
  const locale = resolveRequestLocale(c);
  const body = await c.req.json();
  const parsed = promptSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: formatZodValidationMessage(locale, parsed.error) }, 400);

  const now = Date.now();
  const id = `prompt-${crypto.randomUUID().slice(0, 8)}`;
  const baseSlug = toSlug(parsed.data.slug || parsed.data.title);
  const existingSlug = db.select().from(prompts).where(eq(prompts.slug, baseSlug)).get();
  const slug = existingSlug ? `${baseSlug}-${id.slice(-4)}` : baseSlug;

  const row = {
    id,
    title: parsed.data.title.trim(),
    slug,
    category: parsed.data.category.trim().toLowerCase(),
    description: parsed.data.description.trim(),
    content: parsed.data.content,
    tags: JSON.stringify(parsed.data.tags),
    isBuiltin: 0,
    createdAt: now,
    updatedAt: now,
  };
  db.insert(prompts).values(row).run();
  return c.json({ prompt: hydratePrompt(row) }, 201);
});

promptsRouter.post('/:id/duplicate', (c) => {
  const locale = resolveRequestLocale(c);
  const id = c.req.param('id');
  const existing = db.select().from(prompts).where(eq(prompts.id, id)).get();
  if (!existing) return c.json({ error: tServer(locale, 'errors.promptNotFound') }, 404);

  const now = Date.now();
  const newId = `prompt-${crypto.randomUUID().slice(0, 8)}`;
  const row = {
    ...existing,
    id: newId,
    title: `${existing.title} Copy`,
    slug: `${existing.slug}-${newId.slice(-4)}`,
    isBuiltin: 0,
    createdAt: now,
    updatedAt: now,
  };
  db.insert(prompts).values(row).run();
  return c.json({ prompt: hydratePrompt(row) }, 201);
});

promptsRouter.put('/:id', async (c) => {
  const locale = resolveRequestLocale(c);
  const id = c.req.param('id');
  const existing = db.select().from(prompts).where(eq(prompts.id, id)).get();
  if (!existing) return c.json({ error: tServer(locale, 'errors.promptNotFound') }, 404);

  const body = await c.req.json();
  const parsed = promptSchema.partial().safeParse(body);
  if (!parsed.success) return c.json({ error: formatZodValidationMessage(locale, parsed.error) }, 400);

  const updated = {
    title: parsed.data.title?.trim() ?? existing.title,
    slug: parsed.data.slug ? toSlug(parsed.data.slug) : existing.slug,
    category: parsed.data.category?.trim().toLowerCase() ?? existing.category,
    description: parsed.data.description?.trim() ?? existing.description,
    content: parsed.data.content ?? existing.content,
    tags: parsed.data.tags ? JSON.stringify(parsed.data.tags) : existing.tags,
    updatedAt: Date.now(),
  };

  const row = db.update(prompts).set(updated).where(eq(prompts.id, id)).returning().get()!;
  return c.json({ prompt: hydratePrompt(row) });
});

promptsRouter.delete('/:id', (c) => {
  const locale = resolveRequestLocale(c);
  const id = c.req.param('id');
  const existing = db.select().from(prompts).where(eq(prompts.id, id)).get();
  if (!existing) return c.json({ error: tServer(locale, 'errors.promptNotFound') }, 404);
  db.delete(prompts).where(eq(prompts.id, id)).run();
  return c.json({ ok: true });
});
