import crypto from 'node:crypto';
import { Hono } from 'hono';
import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.js';
import { skills } from '../db/schema.js';
import { formatZodValidationMessage, resolveRequestLocale, tServer } from '../i18n/index.js';

const skillSchema = z.object({
  name: z.string().min(1).max(120),
  slug: z.string().min(1).max(120).optional(),
  description: z.string().min(1).max(500),
  triggerPatterns: z.array(z.string()).default([]),
  allowedTools: z.array(z.string()).default(['fs_read']),
  instructionsMd: z.string().min(1),
});

function toSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || `skill-${Date.now()}`;
}

function hydrateSkill(row: typeof skills.$inferSelect) {
  return {
    ...row,
    triggerPatterns: JSON.parse(row.triggerPatterns || '[]') as string[],
    allowedTools: JSON.parse(row.allowedTools || '[]') as string[],
    isBuiltin: Boolean(row.isBuiltin),
  };
}

export const skillsRouter = new Hono();

skillsRouter.get('/', (c) => {
  const q = (c.req.query('q') || '').trim().toLowerCase();
  const rows = db.select().from(skills).orderBy(desc(skills.isBuiltin), skills.name).all();
  const hydrated = rows.map(hydrateSkill);
  const filtered = q
    ? hydrated.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.slug.toLowerCase().includes(q) ||
          s.description.toLowerCase().includes(q),
      )
    : hydrated;
  return c.json({ skills: filtered });
});

skillsRouter.post('/', async (c) => {
  const locale = resolveRequestLocale(c);
  const body = await c.req.json();
  const parsed = skillSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: formatZodValidationMessage(locale, parsed.error) }, 400);
  }
  const now = Date.now();
  const id = `skill-${crypto.randomUUID().slice(0, 8)}`;
  const baseSlug = toSlug(parsed.data.slug || parsed.data.name);
  const existingSlug = db.select().from(skills).where(eq(skills.slug, baseSlug)).get();
  const slug = existingSlug ? `${baseSlug}-${id.slice(-4)}` : baseSlug;

  const row = {
    id,
    name: parsed.data.name.trim(),
    slug,
    description: parsed.data.description.trim(),
    triggerPatterns: JSON.stringify(parsed.data.triggerPatterns),
    allowedTools: JSON.stringify(parsed.data.allowedTools),
    instructionsMd: parsed.data.instructionsMd,
    isBuiltin: 0,
    createdAt: now,
    updatedAt: now,
  };
  db.insert(skills).values(row).run();
  return c.json({ skill: hydrateSkill(row) }, 201);
});

skillsRouter.put('/:id', async (c) => {
  const locale = resolveRequestLocale(c);
  const id = c.req.param('id');
  const existing = db.select().from(skills).where(eq(skills.id, id)).get();
  if (!existing) return c.json({ error: tServer(locale, 'errors.skillNotFound') }, 404);

  const body = await c.req.json();
  const parsed = skillSchema.partial().safeParse(body);
  if (!parsed.success) return c.json({ error: formatZodValidationMessage(locale, parsed.error) }, 400);

  const updated = {
    name: parsed.data.name?.trim() ?? existing.name,
    slug: parsed.data.slug ? toSlug(parsed.data.slug) : existing.slug,
    description: parsed.data.description?.trim() ?? existing.description,
    triggerPatterns: parsed.data.triggerPatterns
      ? JSON.stringify(parsed.data.triggerPatterns)
      : existing.triggerPatterns,
    allowedTools: parsed.data.allowedTools
      ? JSON.stringify(parsed.data.allowedTools)
      : existing.allowedTools,
    instructionsMd: parsed.data.instructionsMd ?? existing.instructionsMd,
    updatedAt: Date.now(),
  };

  db.update(skills).set(updated).where(eq(skills.id, id)).run();
  const row = db.select().from(skills).where(eq(skills.id, id)).get()!;
  return c.json({ skill: hydrateSkill(row) });
});

skillsRouter.delete('/:id', (c) => {
  const locale = resolveRequestLocale(c);
  const id = c.req.param('id');
  const existing = db.select().from(skills).where(eq(skills.id, id)).get();
  if (!existing) return c.json({ error: tServer(locale, 'errors.skillNotFound') }, 404);
  db.delete(skills).where(eq(skills.id, id)).run();
  return c.json({ ok: true });
});
