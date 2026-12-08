import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Hono } from 'hono';
import { resolveRequestLocale, tServer } from '../i18n/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DOCS_ROOT = path.resolve(__dirname, '..', '..', '..', '..', 'docs');

export interface DocLanguageMeta {
  id: 'en' | 'tanglish' | 'ta';
  label: string;
  nativeLabel: string;
}

export interface DocChapterDefinition {
  slug:
    | '01-USER-GUIDE'
    | '02-DEVELOPER-GUIDE'
    | '03-API-AND-DATA-REFERENCE'
    | '04-CONTRIBUTING-AND-TROUBLESHOOTING';
  number: string;
  title: string;
  description: string;
  order: number;
}

export interface DocHeading {
  level: 1 | 2 | 3;
  text: string;
  id: string;
}

export const LANGUAGES: readonly DocLanguageMeta[] = [
  { id: 'en', label: 'English', nativeLabel: 'English' },
  { id: 'tanglish', label: 'Tanglish', nativeLabel: 'Tanglish' },
  { id: 'ta', label: 'Tamil', nativeLabel: 'தமிழ்' },
] as const;

export const CHAPTERS: readonly DocChapterDefinition[] = [
  {
    slug: '01-USER-GUIDE',
    number: '01',
    title: 'User Guide',
    description:
      'Getting started, BYOK vault setup, workspace command center, DiffCard & TerminalCard gates, and shortcuts.',
    order: 1,
  },
  {
    slug: '02-DEVELOPER-GUIDE',
    number: '02',
    title: 'Developer Guide',
    description:
      'Monorepo architecture, backend services, React SPA state & components, testing, and development workflows.',
    order: 2,
  },
  {
    slug: '03-API-AND-DATA-REFERENCE',
    number: '03',
    title: 'API & Data Reference',
    description:
      'Complete REST endpoints, WebSocket events, SQLite schema, Drizzle tables, and shared TypeScript contracts.',
    order: 3,
  },
  {
    slug: '04-CONTRIBUTING-AND-TROUBLESHOOTING',
    number: '04',
    title: 'Contributing & Troubleshooting',
    description:
      'Codebase invariants, Windows PTY & build gotchas, verification checks, and common issue resolution.',
    order: 4,
  },
] as const;

const LANGUAGE_MAP = new Map<string, DocLanguageMeta>(LANGUAGES.map((l) => [l.id, l]));
const CHAPTER_MAP = new Map<string, DocChapterDefinition>(CHAPTERS.map((c) => [c.slug, c]));

function stripInlineMarkdown(raw: string): string {
  return raw
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[*_~]+/g, '')
    .trim();
}

function toHeadingId(text: string, seen: Map<string, number>, fallbackIndex: number): string {
  const base =
    text
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}\s-]/gu, '')
      .trim()
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-+|-+$/g, '') || `section-${fallbackIndex}`;

  const count = seen.get(base) ?? 0;
  seen.set(base, count + 1);
  return count === 0 ? base : `${base}-${count}`;
}

function parseHeadings(markdown: string): DocHeading[] {
  const headings: DocHeading[] = [];
  const seenIds = new Map<string, number>();
  const lines = markdown.split(/\r?\n/);
  let inFence = false;
  let fenceChar = '';

  for (const line of lines) {
    const fenceMatch = line.match(/^\s*(```+|~~~+)/);
    if (fenceMatch) {
      const markerChar = fenceMatch[1][0];
      if (!inFence) {
        inFence = true;
        fenceChar = markerChar;
      } else if (markerChar === fenceChar) {
        inFence = false;
        fenceChar = '';
      }
      continue;
    }

    if (inFence) continue;

    const match = line.match(/^(#{1,3})\s+(.+?)\s*#*\s*$/);
    if (!match) continue;

    const level = match[1].length as 1 | 2 | 3;
    const text = stripInlineMarkdown(match[2]);
    if (!text) continue;

    const id = toHeadingId(text, seenIds, headings.length + 1);
    headings.push({ level, text, id });
  }

  return headings;
}

function computeReadingTimeMin(markdown: string): number {
  const words = markdown.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}

function resolveDocFilePath(lang: DocLanguageMeta['id'], slug: DocChapterDefinition['slug']): string {
  const target = path.resolve(DOCS_ROOT, lang, `${slug}.md`);
  const relative = path.relative(DOCS_ROOT, target);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error('Invalid documentation path');
  }
  return target;
}

export const docsRouter = new Hono();

docsRouter.get('/', (c) => {
  const langQuery = c.req.query('lang');
  const requestedLang = langQuery && LANGUAGE_MAP.has(langQuery)
    ? (langQuery as DocLanguageMeta['id'])
    : null;

  const chapters = CHAPTERS.map((chapter) => {
    const available = requestedLang
      ? fs.existsSync(resolveDocFilePath(requestedLang, chapter.slug))
      : LANGUAGES.some((lang) => fs.existsSync(resolveDocFilePath(lang.id, chapter.slug)));

    return {
      slug: chapter.slug,
      number: chapter.number,
      title: chapter.title,
      description: chapter.description,
      available,
    };
  });

  return c.json({
    languages: LANGUAGES.map(({ id, label, nativeLabel }) => ({
      id,
      label,
      nativeLabel,
    })),
    chapters,
  });
});

docsRouter.get('/:lang/:slug', (c) => {
  const locale = resolveRequestLocale(c);
  const langParam = c.req.param('lang');
  const slugParam = c.req.param('slug');

  const langMeta = LANGUAGE_MAP.get(langParam);
  const chapterMeta = CHAPTER_MAP.get(slugParam);

  if (!langMeta || !chapterMeta) {
    return c.json({ error: tServer(locale, 'errors.invalidDocRequest') }, 400);
  }

  const filePath = resolveDocFilePath(langMeta.id, chapterMeta.slug);
  if (!fs.existsSync(filePath)) {
    return c.json({ error: tServer(locale, 'errors.docNotFound') }, 404);
  }

  const content = fs.readFileSync(filePath, 'utf8');
  const headings = parseHeadings(content);
  const firstH1 = headings.find((h) => h.level === 1);
  const title = firstH1 ? firstH1.text : chapterMeta.title;
  const readingTimeMin = computeReadingTimeMin(content);

  return c.json({
    lang: langMeta.id,
    slug: chapterMeta.slug,
    title,
    content,
    headings,
    readingTimeMin,
  });
});
