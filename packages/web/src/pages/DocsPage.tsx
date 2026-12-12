import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  Hash,
  Info,
  Languages,
  Lightbulb,
  ListTree,
  Search,
  ShieldAlert,
  Terminal,
  Workflow,
  X,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { QueryErrorState } from '@/components/ui/QueryStates';
import { SeoHead } from '@/components/SeoHead';
import { useToast } from '@/components/ui/Toast';
import { useTranslation } from '@/i18n/useTranslation';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { DOC_CHAPTER_SEO, GLOSSARY_DEFINITIONS, getSiteUrl, ROUTE_SEO } from '@/seo/catalog';
import type {
  DocChapterMeta,
  DocChapterSlug,
  DocHeading,
  DocLanguageId,
  DocLanguageInfo,
} from '@/types/padai';

const FALLBACK_LANGUAGES: DocLanguageInfo[] = [
  { id: 'en', label: 'English', nativeLabel: 'English' },
  { id: 'tanglish', label: 'Tanglish', nativeLabel: 'Tanglish' },
  { id: 'ta', label: 'Tamil', nativeLabel: 'தமிழ்' },
];

const DEFAULT_LANG: DocLanguageId = 'en';
const DEFAULT_SLUG: DocChapterSlug = '01-USER-GUIDE';

function isValidLang(value?: string): value is DocLanguageId {
  return value === 'en' || value === 'tanglish' || value === 'ta';
}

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

/* -------------------------------------------------------------------------- */
/* Lightweight Syntax Highlighting (safe across Dark / Light / Abyss / Paper) */
/* -------------------------------------------------------------------------- */

const CODE_KEYWORDS = new Set([
  'import',
  'from',
  'export',
  'const',
  'let',
  'var',
  'function',
  'return',
  'async',
  'await',
  'if',
  'else',
  'for',
  'while',
  'switch',
  'case',
  'break',
  'try',
  'catch',
  'throw',
  'new',
  'type',
  'interface',
  'extends',
  'implements',
  'true',
  'false',
  'null',
  'undefined',
  'SELECT',
  'FROM',
  'WHERE',
  'INSERT',
  'INTO',
  'VALUES',
  'UPDATE',
  'DELETE',
  'CREATE',
  'TABLE',
  'INDEX',
  'pnpm',
  'npm',
  'node',
  'git',
  'npx',
]);

const CODE_COMMENT_RE = /^\s*(#|\/\/|--)/;
const CODE_TOKEN_RE =
  /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_-]*\b|--?[A-Za-z0-9-]+|\/\/.*$)/g;
const CAPS_IDENT_RE = /^[A-Z][A-Za-z0-9_]+$/;
const INLINE_TOKEN_RE =
  /(`[^`]+`|\*\*\*[^*]+\*\*\*|\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*|_[^_]+_|~~[^~]+~~|\[[^\]]+\]\([^)]+\)|<kbd>[^<]+<\/kbd>)/g;
const LINK_EXTRACT_RE = /^\[([^\]]+)\]\(([^)]+)\)$/;

function highlightCodeLine(line: string, lang: string): React.ReactNode {
  const normalized = lang.toLowerCase();
  if (!line) return '\u00A0';

  if (
    (normalized === 'bash' ||
      normalized === 'sh' ||
      normalized === 'zsh' ||
      normalized === 'powershell' ||
      normalized === 'ps1' ||
      normalized === 'ts' ||
      normalized === 'typescript' ||
      normalized === 'tsx' ||
      normalized === 'js' ||
      normalized === 'javascript' ||
      normalized === 'sql') &&
    CODE_COMMENT_RE.test(line)
  ) {
    return <span className="text-slate-400 italic">{line}</span>;
  }

  CODE_TOKEN_RE.lastIndex = 0;

  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = CODE_TOKEN_RE.exec(line)) !== null) {
    if (match.index > lastIndex) {
      parts.push(line.slice(lastIndex, match.index));
    }

    const token = match[0];
    let cls = 'text-slate-100';

    if (token.startsWith('//')) {
      cls = 'text-slate-400 italic';
    } else if (token.startsWith('"') || token.startsWith("'") || token.startsWith('`')) {
      cls = 'text-emerald-300';
    } else if (token.startsWith('-')) {
      cls = 'text-sky-300';
    } else if (token.charCodeAt(0) >= 48 && token.charCodeAt(0) <= 57) {
      cls = 'text-amber-300';
    } else if (CODE_KEYWORDS.has(token)) {
      cls = 'text-amber-300 font-medium';
    } else if (CAPS_IDENT_RE.test(token)) {
      cls = 'text-sky-200';
    }

    parts.push(
      <span key={keyIdx++} className={cls}>
        {token}
      </span>,
    );
    lastIndex = CODE_TOKEN_RE.lastIndex;
  }

  if (lastIndex < line.length) {
    parts.push(line.slice(lastIndex));
  }

  return parts.length > 0 ? parts : line;
}

/* -------------------------------------------------------------------------- */
/* Code & Mermaid Card                                                        */
/* -------------------------------------------------------------------------- */

const CodeBlockCard: React.FC<{
  code: string;
  language: string;
  onCopy: (text: string, label: string) => void;
}> = React.memo(({ code, language, onCopy }) => {
  const [copied, setCopied] = useState(false);
  const lang = (language || 'text').trim().toLowerCase();
  const isMermaid = lang === 'mermaid';

  const highlightedLines = useMemo(
    () =>
      code.split('\n').map((line, i) => (
        <div key={i} className="min-w-max">
          {isMermaid ? line || '\u00A0' : highlightCodeLine(line, lang)}
        </div>
      )),
    [code, isMermaid, lang],
  );

  const handleCopy = () => {
    onCopy(code, isMermaid ? 'Mermaid diagram' : `${lang} snippet`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div
      className={cn(
        'my-5 overflow-hidden rounded-xl border shadow-xs',
        isMermaid ? 'border-gold/35' : 'border-border-hairline',
      )}
    >
      <div className="flex items-center justify-between gap-2 border-b border-border-hairline bg-bg-elevated px-3.5 py-2">
        <div className="flex items-center gap-2 min-w-0">
          {isMermaid ? (
            <>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-gold/35 bg-gold-soft px-2.5 py-0.5 text-[11px] font-semibold text-gold">
                <Workflow className="h-3 w-3" />
                <span>Mermaid Diagram</span>
              </span>
              <span className="hidden sm:inline text-[11px] font-mono text-text-muted">
                Copy source into Mermaid Live / IDE preview
              </span>
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-medium uppercase tracking-wider text-text-secondary">
              <Terminal className="h-3.5 w-3.5 text-gold" />
              <span>{lang || 'text'}</span>
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleCopy}
          aria-label={isMermaid ? 'Copy Mermaid diagram code' : `Copy ${lang} code`}
          className="inline-flex min-h-[28px] items-center gap-1.5 rounded-md border border-border-hairline bg-bg-surface px-2.5 text-[11px] font-medium text-text-secondary hover:border-gold/60 hover:text-text-primary"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-status-success" />
              <span className="text-status-success">Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>

      <pre className="overflow-x-auto bg-bg-terminal p-4 font-mono text-[12.5px] leading-6 text-slate-100">
        <code>{highlightedLines}</code>
      </pre>
    </div>
  );
});

/* -------------------------------------------------------------------------- */
/* Markdown Block & Inline Parser                                             */
/* -------------------------------------------------------------------------- */

type CalloutKind = 'note' | 'tip' | 'warning' | 'important' | 'caution';

type MdBlock =
  | { type: 'heading'; level: 1 | 2 | 3 | 4; text: string; raw: string; id: string }
  | { type: 'code'; language: string; code: string }
  | { type: 'hr' }
  | { type: 'blockquote'; callout?: CalloutKind; title?: string; lines: string[] }
  | { type: 'list'; ordered: boolean; items: Array<{ text: string; checked?: boolean }> }
  | { type: 'table'; headers: string[]; alignments: Array<'left' | 'center' | 'right'>; rows: string[][] }
  | { type: 'paragraph'; text: string };

const CALLOUT_META: Record<
  CalloutKind,
  { label: string; Icon: React.FC<{ className?: string }>; borderCls: string; badgeCls: string }
> = {
  note: {
    label: 'Note',
    Icon: Info,
    borderCls: 'border-status-info/40 bg-bg-elevated/80',
    badgeCls: 'text-status-info',
  },
  tip: {
    label: 'Tip',
    Icon: Lightbulb,
    borderCls: 'border-status-success/40 bg-status-success-soft',
    badgeCls: 'text-status-success',
  },
  warning: {
    label: 'Warning',
    Icon: AlertTriangle,
    borderCls: 'border-status-warning/45 bg-gold-soft',
    badgeCls: 'text-status-warning',
  },
  important: {
    label: 'Important',
    Icon: ShieldAlert,
    borderCls: 'border-gold/45 bg-gold-soft',
    badgeCls: 'text-gold',
  },
  caution: {
    label: 'Caution',
    Icon: ShieldAlert,
    borderCls: 'border-status-danger/45 bg-bg-elevated/80',
    badgeCls: 'text-status-danger',
  },
};

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|') || !trimmed.includes('-')) return false;
  const cells = splitTableRow(trimmed);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function parseTableAlignments(line: string): Array<'left' | 'center' | 'right'> {
  return splitTableRow(line).map((cell) => {
    if (cell.startsWith(':') && cell.endsWith(':')) return 'center';
    if (cell.endsWith(':')) return 'right';
    return 'left';
  });
}

function detectCallout(lines: string[]): { callout?: CalloutKind; title?: string; body: string[] } {
  if (lines.length === 0) return { body: lines };
  const first = lines[0].trim();

  const gfmMatch = first.match(/^\[!(NOTE|TIP|WARNING|IMPORTANT|CAUTION)\]\s*(.*)$/i);
  if (gfmMatch) {
    const kind = gfmMatch[1].toLowerCase() as CalloutKind;
    const rest = gfmMatch[2] ? [gfmMatch[2], ...lines.slice(1)] : lines.slice(1);
    return { callout: kind, title: CALLOUT_META[kind].label, body: rest };
  }

  const labelMatch = first.match(
    /^\*\*(Note|Tip|Warning|Important|Caution|Needs Verification)\b[:*]*(.*)$/i,
  );
  if (labelMatch) {
    const rawKind = labelMatch[1].toLowerCase();
    const kind: CalloutKind =
      rawKind === 'tip'
        ? 'tip'
        : rawKind === 'warning' || rawKind === 'needs verification'
          ? 'warning'
          : rawKind === 'important'
            ? 'important'
            : rawKind === 'caution'
              ? 'caution'
              : 'note';
    const remainder = labelMatch[2].replace(/^\*\*\s*/, '').trim();
    const body = remainder ? [remainder, ...lines.slice(1)] : lines.slice(1);
    return { callout: kind, title: labelMatch[1], body };
  }

  if (/\[Needs Verification\]/i.test(first)) {
    return { callout: 'warning', title: 'Needs Verification', body: lines };
  }

  return { body: lines };
}

function parseMarkdownBlocks(markdown: string): MdBlock[] {
  const lines = markdown.split(/\r?\n/);
  const blocks: MdBlock[] = [];
  const seenIds = new Map<string, number>();
  let headingCounter = 0;
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Skip blank lines
    if (!line.trim()) {
      i++;
      continue;
    }

    // Fenced code blocks (``` or ~~~)
    const fenceMatch = line.match(/^\s*(```+|~~~+)(.*)$/);
    if (fenceMatch) {
      const fence = fenceMatch[1];
      const fenceChar = fence[0];
      const fenceLen = fence.length;
      const language = fenceMatch[2].trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length) {
        const closeMatch = lines[i].match(/^\s*(```+|~~~+)\s*$/);
        if (closeMatch && closeMatch[1][0] === fenceChar && closeMatch[1].length >= fenceLen) {
          i++;
          break;
        }
        codeLines.push(lines[i]);
        i++;
      }
      blocks.push({ type: 'code', language, code: codeLines.join('\n') });
      continue;
    }

    // Horizontal rule
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      blocks.push({ type: 'hr' });
      i++;
      continue;
    }

    // Headings (# to ####)
    const headingMatch = line.match(/^(#{1,4})\s+(.+?)\s*#*\s*$/);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3 | 4;
      const raw = headingMatch[2];
      const text = stripInlineMarkdown(raw);
      let id = '';
      if (level <= 3) {
        headingCounter++;
        id = toHeadingId(text, seenIds, headingCounter);
      } else {
        id = `sub-${i}`;
      }
      blocks.push({ type: 'heading', level, text, raw, id });
      i++;
      continue;
    }

    // Table
    if (
      line.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1])
    ) {
      const headers = splitTableRow(line);
      const alignments = parseTableAlignments(lines[i + 1]);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
        rows.push(splitTableRow(lines[i]));
        i++;
      }
      blocks.push({ type: 'table', headers, alignments, rows });
      continue;
    }

    // Blockquote / Callout
    if (/^\s*>\s?/.test(line)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^\s*>\s?/, ''));
        i++;
      }
      const { callout, title, body } = detectCallout(quoteLines);
      blocks.push({ type: 'blockquote', callout, title, lines: body });
      continue;
    }

    // Lists (unordered or ordered)
    const ulMatch = line.match(/^\s*[-*+]\s+(.*)$/);
    const olMatch = line.match(/^\s*\d+\.\s+(.*)$/);
    if (ulMatch || olMatch) {
      const ordered = Boolean(olMatch);
      const items: Array<{ text: string; checked?: boolean }> = [];
      const itemPattern = ordered ? /^\s*\d+\.\s+(.*)$/ : /^\s*[-*+]\s+(.*)$/;

      while (i < lines.length) {
        const current = lines[i];
        const m = current.match(itemPattern);
        if (m) {
          let itemText = m[1];
          let checked: boolean | undefined;
          const taskMatch = itemText.match(/^\[( |x|X)\]\s+(.*)$/);
          if (taskMatch) {
            checked = taskMatch[1].toLowerCase() === 'x';
            itemText = taskMatch[2];
          }
          items.push({ text: itemText, checked });
          i++;
          continue;
        }
        // Continuation indented line
        if (/^\s{2,}\S/.test(current) && items.length > 0) {
          items[items.length - 1].text += ` ${current.trim()}`;
          i++;
          continue;
        }
        break;
      }
      blocks.push({ type: 'list', ordered, items });
      continue;
    }

    // Paragraph (stop before next block construct)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^\s*(```+|~~~+)/.test(lines[i]) &&
      !/^#{1,4}\s+/.test(lines[i]) &&
      !/^\s*>\s?/.test(lines[i]) &&
      !/^\s*([-*+]|\d+\.)\s+/.test(lines[i]) &&
      !/^\s*([-*_])(\s*\1){2,}\s*$/.test(lines[i]) &&
      !(lines[i].includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: 'paragraph', text: paraLines.join(' ') });
    }
  }

  return blocks;
}

/* -------------------------------------------------------------------------- */
/* Inline Markdown Renderer                                                   */
/* -------------------------------------------------------------------------- */

function resolveInternalDocRoute(
  href: string,
  currentLang: DocLanguageId,
): { kind: 'anchor'; id: string } | { kind: 'doc'; path: string; hash?: string } | { kind: 'external' } {
  if (href.startsWith('#')) {
    return { kind: 'anchor', id: href.slice(1) };
  }
  if (/^(https?:|mailto:)/i.test(href)) {
    return { kind: 'external' };
  }

  const [rawPath, hash] = href.split('#');
  const mdMatch = rawPath.match(
    /(?:^|\/)(?:(en|tanglish|ta)\/)?(01-USER-GUIDE|02-DEVELOPER-GUIDE|03-API-AND-DATA-REFERENCE|04-CONTRIBUTING-AND-TROUBLESHOOTING)\.md$/i,
  );
  if (mdMatch) {
    const targetLang = (mdMatch[1]?.toLowerCase() as DocLanguageId | undefined) || currentLang;
    const targetSlug = mdMatch[2].toUpperCase();
    return { kind: 'doc', path: `/docs/${targetLang}/${targetSlug}`, hash };
  }

  return { kind: 'external' };
}

const InlineMarkdown: React.FC<{
  text: string;
  currentLang: DocLanguageId;
  onNavigateDoc: (path: string, hash?: string) => void;
  onJumpAnchor: (id: string) => void;
}> = React.memo(({ text, currentLang, onNavigateDoc, onJumpAnchor }) => {
  const segments: Array<{ kind: 'text'; value: string } | { kind: 'token'; value: string }> = [];
  INLINE_TOKEN_RE.lastIndex = 0;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = INLINE_TOKEN_RE.exec(text)) !== null) {
    if (match.index > lastIdx) {
      segments.push({ kind: 'text', value: text.slice(lastIdx, match.index) });
    }
    segments.push({ kind: 'token', value: match[0] });
    lastIdx = INLINE_TOKEN_RE.lastIndex;
  }

  if (lastIdx < text.length) {
    segments.push({ kind: 'text', value: text.slice(lastIdx) });
  }

  if (segments.length === 0) return null;

  const nodes: React.ReactNode[] = [];
  let k = 0;
  for (const seg of segments) {
    if (seg.kind === 'text') {
      nodes.push(seg.value);
      continue;
    }

    const token = seg.value;
    if (token.startsWith('`')) {
      nodes.push(
        <code
          key={k++}
          className="rounded border border-border-subtle bg-bg-elevated px-1.5 py-0.5 font-mono text-[0.84em] text-gold"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('***')) {
      nodes.push(
        <strong key={k++} className="font-semibold italic text-text-primary">
          {token.slice(3, -3)}
        </strong>,
      );
    } else if (token.startsWith('**') || token.startsWith('__')) {
      nodes.push(
        <strong key={k++} className="font-semibold text-text-primary">
          <InlineMarkdown
            text={token.slice(2, -2)}
            currentLang={currentLang}
            onNavigateDoc={onNavigateDoc}
            onJumpAnchor={onJumpAnchor}
          />
        </strong>,
      );
    } else if (token.startsWith('*') || token.startsWith('_')) {
      nodes.push(
        <em key={k++} className="italic">
          {token.slice(1, -1)}
        </em>,
      );
    } else if (token.startsWith('~~')) {
      nodes.push(
        <del key={k++} className="line-through text-text-muted">
          {token.slice(2, -2)}
        </del>,
      );
    } else if (token.startsWith('<kbd>')) {
      nodes.push(
        <kbd
          key={k++}
          className="rounded border border-border-hairline bg-bg-elevated px-1.5 py-0.5 font-mono text-[11px] font-medium text-text-primary shadow-2xs"
        >
          {token.slice(5, -6)}
        </kbd>,
      );
    } else if (token.startsWith('[')) {
      const linkMatch = LINK_EXTRACT_RE.exec(token);
      if (linkMatch) {
        const [, label, href] = linkMatch;
        const resolved = resolveInternalDocRoute(href, currentLang);
        if (resolved.kind === 'anchor') {
          nodes.push(
            <button
              key={k++}
              type="button"
              onClick={() => onJumpAnchor(resolved.id)}
              className="font-medium text-gold underline decoration-gold/40 underline-offset-4 hover:text-gold-hover hover:decoration-gold"
            >
              {label}
            </button>,
          );
        } else if (resolved.kind === 'doc') {
          nodes.push(
            <button
              key={k++}
              type="button"
              onClick={() => onNavigateDoc(resolved.path, resolved.hash)}
              className="font-medium text-gold underline decoration-gold/40 underline-offset-4 hover:text-gold-hover hover:decoration-gold"
            >
              {label}
            </button>,
          );
        } else {
          nodes.push(
            <a
              key={k++}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 font-medium text-gold underline decoration-gold/40 underline-offset-4 hover:text-gold-hover hover:decoration-gold"
            >
              <span>{label}</span>
              <ExternalLink className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />
            </a>,
          );
        }
      } else {
        nodes.push(token);
      }
    }
  }

  return <>{nodes}</>;
});

/* -------------------------------------------------------------------------- */
/* Loading Skeleton                                                           */
/* -------------------------------------------------------------------------- */

const DocsLoadingSkeleton: React.FC = () => (
  <div className="space-y-6 animate-pulse" aria-label="Loading documentation">
    <div className="space-y-3 border-b border-border-subtle pb-5">
      <div className="h-4 w-32 rounded bg-bg-elevated" />
      <div className="h-8 w-3/4 rounded-lg bg-bg-elevated" />
      <div className="h-4 w-1/2 rounded bg-bg-elevated" />
    </div>
    <div className="space-y-3">
      <div className="h-4 w-full rounded bg-bg-elevated" />
      <div className="h-4 w-11/12 rounded bg-bg-elevated" />
      <div className="h-4 w-4/5 rounded bg-bg-elevated" />
    </div>
    <div className="h-36 w-full rounded-xl bg-bg-elevated" />
    <div className="space-y-3">
      <div className="h-6 w-48 rounded bg-bg-elevated" />
      <div className="h-4 w-full rounded bg-bg-elevated" />
      <div className="h-4 w-5/6 rounded bg-bg-elevated" />
    </div>
  </div>
);

const DocsArticleBody: React.FC<{
  blocks: MdBlock[];
  activeLang: DocLanguageId;
  onNavigateDoc: (path: string, hash?: string) => void;
  onJumpAnchor: (id: string) => void;
  onCopySectionLink: (id: string) => void;
  onCopyCode: (text: string, label: string) => void;
}> = React.memo(({ blocks, activeLang, onNavigateDoc, onJumpAnchor, onCopySectionLink, onCopyCode }) => (
  <div className="max-w-none space-y-1">
    {blocks.map((block, idx) => {
      if (block.type === 'heading') {
        const HeadingTag =
          block.level === 1
            ? 'h1'
            : block.level === 2
              ? 'h2'
              : block.level === 3
                ? 'h3'
                : 'h4';
        return (
          <HeadingTag
            key={idx}
            id={block.id}
            className={cn(
              'group scroll-mt-6 flex items-center gap-2 font-[var(--font-display)] tracking-tight text-text-primary',
              block.level === 1 &&
                'mt-1 mb-5 border-b border-border-hairline pb-3 text-2xl font-bold sm:text-3xl',
              block.level === 2 &&
                'mt-9 mb-3 border-b border-border-subtle pb-2 text-xl font-bold',
              block.level === 3 && 'mt-6 mb-2 text-base font-semibold text-gold',
              block.level === 4 && 'mt-4 mb-1.5 text-sm font-semibold',
            )}
          >
            <span>
              <InlineMarkdown
                text={block.raw}
                currentLang={activeLang}
                onNavigateDoc={onNavigateDoc}
                onJumpAnchor={onJumpAnchor}
              />
            </span>
            {block.level <= 3 && (
              <button
                type="button"
                onClick={() => onCopySectionLink(block.id)}
                aria-label={`Copy link to ${block.text}`}
                className="opacity-0 group-hover:opacity-100 focus:opacity-100 rounded p-1 text-text-muted hover:bg-bg-elevated hover:text-gold transition-opacity"
              >
                <Hash className="h-3.5 w-3.5" />
              </button>
            )}
          </HeadingTag>
        );
      }

      if (block.type === 'code') {
        return (
          <CodeBlockCard
            key={idx}
            code={block.code}
            language={block.language}
            onCopy={onCopyCode}
          />
        );
      }

      if (block.type === 'hr') {
        return <hr key={idx} className="my-7 border-border-hairline" />;
      }

      if (block.type === 'blockquote') {
        if (block.callout) {
          const meta = CALLOUT_META[block.callout];
          const Icon = meta.Icon;
          return (
            <div
              key={idx}
              className={cn(
                'my-5 rounded-xl border-l-4 border p-4',
                meta.borderCls,
              )}
            >
              <div className={cn('mb-1.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wider', meta.badgeCls)}>
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{block.title || meta.label}</span>
              </div>
              <div className="space-y-1.5 text-sm leading-7 text-text-secondary">
                {block.lines.map((line, li) => (
                  <p key={li}>
                    <InlineMarkdown
                      text={line}
                      currentLang={activeLang}
                      onNavigateDoc={onNavigateDoc}
                      onJumpAnchor={onJumpAnchor}
                    />
                  </p>
                ))}
              </div>
            </div>
          );
        }

        return (
          <blockquote
            key={idx}
            className="my-5 rounded-r-xl border-l-4 border-gold/60 bg-bg-elevated/60 px-4 py-3 text-sm leading-7 text-text-secondary"
          >
            {block.lines.map((line, li) => (
              <p key={li}>
                <InlineMarkdown
                  text={line}
                  currentLang={activeLang}
                  onNavigateDoc={onNavigateDoc}
                  onJumpAnchor={onJumpAnchor}
                />
              </p>
            ))}
          </blockquote>
        );
      }

      if (block.type === 'table') {
        return (
          <div
            key={idx}
            className="my-5 overflow-x-auto rounded-xl border border-border-hairline"
          >
            <table className="w-full border-collapse text-left text-xs sm:text-[13px]">
              <thead className="border-b border-border-hairline bg-bg-elevated text-text-primary">
                <tr>
                  {block.headers.map((header, hi) => (
                    <th
                      key={hi}
                      className={cn(
                        'px-3.5 py-2.5 font-semibold whitespace-nowrap',
                        block.alignments[hi] === 'center' && 'text-center',
                        block.alignments[hi] === 'right' && 'text-right',
                      )}
                    >
                      <InlineMarkdown
                        text={header}
                        currentLang={activeLang}
                        onNavigateDoc={onNavigateDoc}
                        onJumpAnchor={onJumpAnchor}
                      />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle bg-bg-surface">
                {block.rows.map((row, ri) => (
                  <tr key={ri} className="hover:bg-bg-elevated/45 transition-colors">
                    {block.headers.map((_, ci) => (
                      <td
                        key={ci}
                        className={cn(
                          'px-3.5 py-2.5 align-top leading-6 text-text-secondary',
                          block.alignments[ci] === 'center' && 'text-center',
                          block.alignments[ci] === 'right' && 'text-right',
                        )}
                      >
                        <InlineMarkdown
                          text={row[ci] ?? ''}
                          currentLang={activeLang}
                          onNavigateDoc={onNavigateDoc}
                          onJumpAnchor={onJumpAnchor}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      }

      if (block.type === 'list') {
        const ListTag = block.ordered ? 'ol' : 'ul';
        return (
          <ListTag
            key={idx}
            className={cn(
              'my-3.5 space-y-1.5 pl-5 text-sm leading-7 text-text-secondary',
              block.ordered ? 'list-decimal marker:font-mono marker:text-gold' : 'list-disc marker:text-gold',
            )}
          >
            {block.items.map((item, li) => (
              <li key={li} className={cn(item.checked !== undefined && 'list-none -ml-4 flex items-start gap-2')}>
                {item.checked !== undefined && (
                  <span
                    aria-label={item.checked ? 'Completed' : 'Pending'}
                    className={cn(
                      'mt-1.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px]',
                      item.checked
                        ? 'border-status-success bg-status-success-soft text-status-success'
                        : 'border-border-hairline bg-bg-elevated text-transparent',
                    )}
                  >
                    <Check className="h-3 w-3" />
                  </span>
                )}
                <span>
                  <InlineMarkdown
                    text={item.text}
                    currentLang={activeLang}
                    onNavigateDoc={onNavigateDoc}
                    onJumpAnchor={onJumpAnchor}
                  />
                </span>
              </li>
            ))}
          </ListTag>
        );
      }

      return (
        <p key={idx} className="my-3 text-sm leading-7 text-text-secondary">
          <InlineMarkdown
            text={block.text}
            currentLang={activeLang}
            onNavigateDoc={onNavigateDoc}
            onJumpAnchor={onJumpAnchor}
          />
        </p>
      );
    })}
  </div>
));

/* -------------------------------------------------------------------------- */
/* DocsPage                                                                   */
/* -------------------------------------------------------------------------- */

export const DocsPage: React.FC = () => {
  const { lang: langParam, slug: slugParam } = useParams<{ lang?: string; slug?: string }>();
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const { t, language } = useTranslation();
  const contentTopRef = useRef<HTMLDivElement>(null);

  const activeLang: DocLanguageId = isValidLang(langParam)
    ? langParam
    : language === 'ta' && !slugParam
      ? 'ta'
      : DEFAULT_LANG;
  const activeSlug = (slugParam || DEFAULT_SLUG) as DocChapterSlug;
  const uiLocale = activeLang === 'ta' ? 'ta' : 'en';
  const chapterSeo = DOC_CHAPTER_SEO[activeSlug] ?? DOC_CHAPTER_SEO['01-USER-GUIDE'];
  const siteUrl = getSiteUrl();

  const docAlternates = useMemo(
    () => [
      { hreflang: 'en', path: `/docs/en/${activeSlug}` },
      { hreflang: 'ta', path: `/docs/ta/${activeSlug}` },
      { hreflang: 'ta-Latn', path: `/docs/tanglish/${activeSlug}` },
      { hreflang: 'x-default', path: `/docs/en/${activeSlug}` },
    ],
    [activeSlug],
  );

  const [filterQuery, setFilterQuery] = useState('');
  const [activeHeadingId, setActiveHeadingId] = useState<string>('');

  const indexQuery = useQuery({
    queryKey: ['docs-index', activeLang],
    queryFn: () => api.listDocs(activeLang),
  });

  const docQuery = useQuery({
    queryKey: ['docs-doc', activeLang, activeSlug],
    queryFn: () => api.getDoc(activeLang, activeSlug),
  });

  const languages = indexQuery.data?.languages || FALLBACK_LANGUAGES;
  const chapters: DocChapterMeta[] = indexQuery.data?.chapters || [];
  const doc = docQuery.data;

  const docJsonLd = useMemo(() => {
    const canonicalPath = `/docs/${activeLang}/${activeSlug}`;
    const articleSchema: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': 'TechArticle',
      headline: doc?.title || chapterSeo.title[activeLang],
      description: chapterSeo.description[activeLang],
      inLanguage: activeLang === 'tanglish' ? 'ta-Latn' : activeLang,
      mainEntityOfPage: `${siteUrl}${canonicalPath}`,
      url: `${siteUrl}${canonicalPath}`,
      author: { '@type': 'Organization', name: 'PadAI (படை)', url: siteUrl },
      about: chapterSeo.about,
    };
    const breadcrumbSchema: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'PadAI', item: `${siteUrl}/workspace` },
        {
          '@type': 'ListItem',
          position: 2,
          name: ROUTE_SEO.docs.breadcrumbName[uiLocale],
          item: `${siteUrl}/docs`,
        },
        {
          '@type': 'ListItem',
          position: 3,
          name: doc?.title || chapterSeo.title[activeLang],
          item: `${siteUrl}${canonicalPath}`,
        },
      ],
    };
    return [articleSchema, breadcrumbSchema];
  }, [activeLang, activeSlug, chapterSeo, doc?.title, siteUrl, uiLocale]);

  const currentChapterIdx = chapters.findIndex((c) => c.slug === activeSlug);
  const currentChapter = currentChapterIdx >= 0 ? chapters[currentChapterIdx] : undefined;
  const prevChapter = currentChapterIdx > 0 ? chapters[currentChapterIdx - 1] : undefined;
  const nextChapter =
    currentChapterIdx >= 0 && currentChapterIdx < chapters.length - 1
      ? chapters[currentChapterIdx + 1]
      : undefined;

  const blocks = useMemo(() => (doc ? parseMarkdownBlocks(doc.content) : []), [doc]);

  // Filter chapters and headings by quick search
  const normalizedQuery = filterQuery.trim().toLowerCase();
  const filteredChapters = useMemo(() => {
    if (!normalizedQuery) return chapters;
    return chapters.filter(
      (c) =>
        c.title.toLowerCase().includes(normalizedQuery) ||
        c.description.toLowerCase().includes(normalizedQuery) ||
        c.number.includes(normalizedQuery) ||
        c.slug.toLowerCase().includes(normalizedQuery),
    );
  }, [chapters, normalizedQuery]);

  const tocHeadings = useMemo(() => {
    const raw = doc?.headings || [];
    const subHeadings = raw.filter((h) => h.level >= 2);
    const list = subHeadings.length > 0 ? subHeadings : raw;
    if (!normalizedQuery) return list;
    return list.filter((h) => h.text.toLowerCase().includes(normalizedQuery));
  }, [doc?.headings, normalizedQuery]);

  // Track active heading in viewport
  useEffect(() => {
    if (!doc?.headings?.length) return;
    setActiveHeadingId(doc.headings[0]?.id || '');

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target?.id) {
          setActiveHeadingId(visible[0].target.id);
        }
      },
      { rootMargin: '-15% 0px -70% 0px', threshold: 0.1 },
    );

    const elements = doc.headings
      .map((h) => document.getElementById(h.id))
      .filter((el): el is HTMLElement => Boolean(el));

    for (const el of elements) {
      observer.observe(el);
    }

    return () => observer.disconnect();
  }, [doc]);

  const scrollToHeading = useCallback((id: string) => {
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setActiveHeadingId(id);
    }
  }, []);

  const navigateToDoc = useCallback(
    (path: string, hash?: string) => {
      navigate(path);
      if (hash) {
        setTimeout(() => scrollToHeading(hash), 150);
      } else {
        contentTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    [navigate, scrollToHeading],
  );

  const switchLanguage = (nextLang: DocLanguageId) => {
    navigate(`/docs/${nextLang}/${activeSlug}`);
  };

  const switchChapter = (nextSlug: DocChapterSlug) => {
    navigate(`/docs/${activeLang}/${nextSlug}`);
    contentTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const copyText = useCallback(
    async (text: string, label: string) => {
      await navigator.clipboard.writeText(text).catch(() => {});
      pushToast(`Copied ${label}`, 'success');
    },
    [pushToast],
  );

  const handleCopyCode = useCallback(
    (text: string, label: string) => {
      void copyText(text, label);
    },
    [copyText],
  );

  const copySectionLink = useCallback(
    (id: string) => {
      const url = `${window.location.origin}/docs/${activeLang}/${activeSlug}#${id}`;
      void copyText(url, 'section link');
    },
    [activeLang, activeSlug, copyText],
  );

  return (
    <div ref={contentTopRef} className="flex min-h-full flex-col bg-bg-canvas pb-20 sm:pb-8">
      <SeoHead
        title={chapterSeo.title[activeLang]}
        description={chapterSeo.description[activeLang]}
        canonicalPath={`/docs/${activeLang}/${activeSlug}`}
        locale={uiLocale}
        ogType="article"
        alternates={docAlternates}
        mdMirrorPath={`/docs/${activeLang}/${activeSlug}.md`}
        jsonLd={docJsonLd}
      />
      {/* Hero Header */}
      <header className="border-b border-border-hairline bg-bg-surface">
        <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-6">
          <nav aria-label="Breadcrumb" className="mb-3 flex flex-wrap items-center gap-1.5 text-xs text-text-muted">
            <Link to="/workspace" className="hover:text-gold">
              PadAI
            </Link>
            <span aria-hidden="true">/</span>
            <Link to="/docs" className="hover:text-gold">
              {ROUTE_SEO.docs.breadcrumbName[uiLocale]}
            </Link>
            <span aria-hidden="true">/</span>
            <span className="font-medium text-text-primary">
              {currentChapter ? `${currentChapter.number} · ${currentChapter.title}` : activeSlug}
            </span>
          </nav>
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-gold/30 bg-gold-soft px-2.5 py-0.5 font-mono font-semibold text-gold">
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {currentChapter ? `${currentChapter.number} · ${currentChapter.title}` : 'PadAI Docs'}
                  </span>
                </span>
                {doc && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-border-hairline bg-bg-elevated px-2.5 py-0.5 font-mono text-[11px] text-text-secondary">
                    <Clock className="h-3 w-3 text-gold" aria-hidden="true" />
                    <span>{t('dashboard.docsReadingTime', { minutes: doc.readingTimeMin })}</span>
                  </span>
                )}
                {doc && (
                  <span className="hidden sm:inline-flex items-center gap-1 rounded-full border border-border-hairline bg-bg-elevated px-2.5 py-0.5 font-mono text-[11px] text-text-muted">
                    <ListTree className="h-3 w-3" aria-hidden="true" />
                    <span>{doc.headings.length} sections</span>
                  </span>
                )}
              </div>

              <h1 className="font-[var(--font-display)] text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">
                {doc?.title || currentChapter?.title || 'PadAI Documentation'}
              </h1>

              {currentChapter?.description && (
                <p className="max-w-2xl text-sm leading-relaxed text-text-secondary">
                  {currentChapter.description}
                </p>
              )}
            </div>

            {/* Right Controls: Language Switcher + Quick Filter */}
            <div className="flex flex-col gap-3 sm:items-end shrink-0">
              {/* Language Switcher Pills */}
              <div
                role="group"
                aria-label="Documentation language"
                className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-border-hairline bg-bg-elevated p-1"
              >
                <span className="hidden sm:inline-flex items-center gap-1 px-2 text-[11px] font-medium text-text-muted">
                  <Languages className="h-3.5 w-3.5 text-gold" aria-hidden="true" />
                </span>
                {languages.map((lang) => {
                  const active = activeLang === lang.id;
                  return (
                    <button
                      key={lang.id}
                      type="button"
                      onClick={() => switchLanguage(lang.id)}
                      aria-pressed={active}
                      className={cn(
                        'min-h-[34px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
                        active
                          ? 'bg-gold text-on-gold font-semibold shadow-sm'
                          : 'text-text-secondary hover:bg-bg-interactive hover:text-text-primary',
                      )}
                    >
                      {lang.nativeLabel}
                    </button>
                  );
                })}
              </div>

              {/* Quick Filter Input */}
              <div className="relative w-full sm:w-72">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={filterQuery}
                  onChange={(e) => setFilterQuery(e.target.value)}
                  placeholder={t('dashboard.docsFilterPlaceholder')}
                  aria-label={t('dashboard.docsFilterPlaceholder')}
                  className="h-9 w-full rounded-lg border border-border-hairline bg-bg-canvas pl-8 pr-8 text-xs text-text-primary placeholder:text-text-muted focus:border-gold focus:outline-none"
                />
                {filterQuery && (
                  <button
                    type="button"
                    onClick={() => setFilterQuery('')}
                    aria-label="Clear filter"
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-text-muted hover:text-text-primary"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main 2-Column Interactive Layout */}
      <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        {indexQuery.isError ? (
          <QueryErrorState
            title={t('dashboard.docsLoadFailed')}
            error={indexQuery.error}
            onRetry={() => void indexQuery.refetch()}
          />
        ) : (
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[276px_minmax(0,1fr)]">
            {/* Left Sticky Navigation Rail */}
            <aside className="space-y-4 lg:sticky lg:top-6" aria-label="Documentation Navigation">
              {/* Chapters List */}
              <div className="rounded-xl border border-border-hairline bg-bg-surface p-3 shadow-2xs">
                <div className="mb-2 flex items-center justify-between px-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                    {t('dashboard.docsChaptersHeading')}
                  </span>
                  <span className="font-mono text-[10px] text-text-muted">
                    {filteredChapters.length}/{chapters.length || 4}
                  </span>
                </div>

                {indexQuery.isLoading ? (
                  <div className="space-y-2 animate-pulse p-1">
                    {[1, 2, 3, 4].map((n) => (
                      <div key={n} className="h-10 rounded-lg bg-bg-elevated" />
                    ))}
                  </div>
                ) : filteredChapters.length === 0 ? (
                  <p className="px-2 py-3 text-xs text-text-muted">
                    No chapters match &ldquo;{filterQuery}&rdquo;
                  </p>
                ) : (
                  <nav className="space-y-1" aria-label="Documentation Chapters">
                    {filteredChapters.map((chapter) => {
                      const active = chapter.slug === activeSlug;
                      return (
                        <Link
                          key={chapter.slug}
                          to={`/docs/${activeLang}/${chapter.slug}`}
                          onClick={() =>
                            contentTopRef.current?.scrollIntoView({
                              behavior: 'smooth',
                              block: 'start',
                            })
                          }
                          aria-current={active ? 'page' : undefined}
                          className={cn(
                            'group flex items-start gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-colors',
                            active
                              ? 'border-gold/45 bg-gold-soft text-text-primary'
                              : 'border-transparent text-text-secondary hover:bg-bg-elevated hover:text-text-primary',
                          )}
                        >
                          <span
                            className={cn(
                              'mt-0.5 flex h-5 w-6 shrink-0 items-center justify-center rounded font-mono text-[11px] font-semibold',
                              active
                                ? 'bg-gold text-on-gold'
                                : 'bg-bg-elevated text-text-muted group-hover:text-text-primary',
                            )}
                          >
                            {chapter.number}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1">
                              <span className="truncate text-xs font-semibold">{chapter.title}</span>
                              {!chapter.available && (
                                <span className="rounded bg-bg-elevated px-1.5 py-0.5 font-mono text-[9px] text-text-muted">
                                  Soon
                                </span>
                              )}
                            </div>
                          </div>
                        </Link>
                      );
                    })}
                  </nav>
                )}
              </div>

              {/* On This Page Jump Links */}
              <div className="rounded-xl border border-border-hairline bg-bg-surface p-3 shadow-2xs">
                <div className="mb-2 flex items-center justify-between px-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                    On This Page
                  </span>
                  {tocHeadings.length > 0 && (
                    <span className="font-mono text-[10px] text-text-muted">
                      {tocHeadings.length}
                    </span>
                  )}
                </div>

                {docQuery.isLoading ? (
                  <div className="space-y-2 animate-pulse p-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <div key={n} className="h-5 rounded bg-bg-elevated" />
                    ))}
                  </div>
                ) : tocHeadings.length === 0 ? (
                  <p className="px-2 py-2 text-xs text-text-muted">
                    {normalizedQuery ? 'No matching headings' : 'No sections in this document'}
                  </p>
                ) : (
                  <ul className="max-h-[46vh] space-y-0.5 overflow-y-auto pr-1">
                    {tocHeadings.map((heading: DocHeading) => {
                      const active = activeHeadingId === heading.id;
                      return (
                        <li key={heading.id}>
                          <button
                            type="button"
                            onClick={() => scrollToHeading(heading.id)}
                            className={cn(
                              'flex w-full items-start gap-1.5 rounded-md px-2 py-1.5 text-left text-xs transition-colors',
                              heading.level === 3 && 'pl-5 text-[11.5px]',
                              active
                                ? 'bg-gold-soft font-semibold text-gold'
                                : 'text-text-secondary hover:bg-bg-elevated hover:text-text-primary',
                            )}
                          >
                            <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-current opacity-60" />
                            <span className="line-clamp-2 leading-snug">{heading.text}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </aside>

            {/* Right Rich Markdown Canvas */}
            <div className="min-w-0 space-y-6">
              <article className="rounded-2xl border border-border-hairline bg-bg-surface p-5 shadow-xs sm:p-8">
                {docQuery.isLoading ? (
                  <DocsLoadingSkeleton />
                ) : docQuery.isError ? (
                  <div className="space-y-4">
                    <QueryErrorState
                      title="Unable to load chapter"
                      error={docQuery.error}
                      onRetry={() => void docQuery.refetch()}
                    />
                    {activeLang !== 'en' && (
                      <div className="flex justify-center">
                        <button
                          type="button"
                          onClick={() => switchLanguage('en')}
                          className="inline-flex min-h-[36px] items-center gap-2 rounded-lg bg-gold px-4 text-xs font-semibold text-on-gold hover:bg-gold-hover"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          <span>Read in English instead</span>
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-6">
                    <aside
                      aria-label="TL;DR Key Takeaway"
                      className="rounded-xl border border-gold/35 bg-gold-soft/40 p-4 text-xs leading-relaxed text-text-primary"
                    >
                      <div className="mb-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-gold">
                        TL;DR · Key Takeaway
                      </div>
                      <p className="text-text-secondary">{chapterSeo.tldr[activeLang]}</p>
                    </aside>

                    <DocsArticleBody
                      blocks={blocks}
                      activeLang={activeLang}
                      onNavigateDoc={navigateToDoc}
                      onJumpAnchor={scrollToHeading}
                      onCopySectionLink={copySectionLink}
                      onCopyCode={handleCopyCode}
                    />

                    <section
                      aria-label="Core Glossary Definitions"
                      className="border-t border-border-hairline pt-6"
                    >
                      <h2 className="mb-3 font-[var(--font-display)] text-base font-semibold text-text-primary">
                        {uiLocale === 'ta' ? 'முக்கியக் கலைச்சொற்கள் (Glossary)' : 'Core Terms & Definitions'}
                      </h2>
                      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {GLOSSARY_DEFINITIONS[uiLocale].map((item) => (
                          <div
                            key={item.term}
                            className="rounded-xl border border-border-hairline bg-bg-elevated/60 p-3.5"
                          >
                            <dt className="font-mono text-xs font-semibold text-gold">{item.term}</dt>
                            <dd className="mt-1 text-xs leading-relaxed text-text-secondary">
                              {item.definition}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </section>
                  </div>
                )}
              </article>

              {/* Previous / Next Chapter Navigation Cards */}
              {(prevChapter || nextChapter) && (
                <nav
                  aria-label="Chapter pagination"
                  className="grid grid-cols-1 gap-3 sm:grid-cols-2"
                >
                  {prevChapter ? (
                    <button
                      type="button"
                      onClick={() => switchChapter(prevChapter.slug)}
                      className="group flex flex-col items-start gap-1 rounded-xl border border-border-hairline bg-bg-surface p-4 text-left hover:border-gold/60 hover:bg-bg-elevated transition-colors"
                    >
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-text-muted group-hover:text-gold">
                        <ArrowLeft className="h-3.5 w-3.5" />
                        <span>{t('dashboard.docsPrevChapter')}</span>
                      </span>
                      <span className="font-[var(--font-display)] text-sm font-semibold text-text-primary">
                        {prevChapter.number} · {prevChapter.title}
                      </span>
                      <span className="line-clamp-1 text-xs text-text-secondary">
                        {prevChapter.description}
                      </span>
                    </button>
                  ) : (
                    <div />
                  )}

                  {nextChapter && (
                    <button
                      type="button"
                      onClick={() => switchChapter(nextChapter.slug)}
                      className="group flex flex-col items-end gap-1 rounded-xl border border-border-hairline bg-bg-surface p-4 text-right hover:border-gold/60 hover:bg-bg-elevated transition-colors"
                    >
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-text-muted group-hover:text-gold">
                        <span>{t('dashboard.docsNextChapter')}</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                      <span className="font-[var(--font-display)] text-sm font-semibold text-text-primary">
                        {nextChapter.number} · {nextChapter.title}
                      </span>
                      <span className="line-clamp-1 text-xs text-text-secondary">
                        {nextChapter.description}
                      </span>
                    </button>
                  )}
                </nav>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
