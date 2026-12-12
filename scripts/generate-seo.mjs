#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const webDistDir = path.join(rootDir, 'packages', 'web', 'dist');
const docsDir = path.join(rootDir, 'docs');
const catalog = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'packages', 'web', 'src', 'seo', 'catalog.json'), 'utf8'),
);

const SITE_URL = (process.env.PADAI_SITE_URL || process.env.VITE_SITE_URL || 'https://padai.dev')
  .trim()
  .replace(/\/+$/, '');

const CHAPTER_SLUGS = [
  '01-USER-GUIDE',
  '02-DEVELOPER-GUIDE',
  '03-API-AND-DATA-REFERENCE',
  '04-CONTRIBUTING-AND-TROUBLESHOOTING',
];

const DOC_LANGS = ['en', 'ta', 'tanglish'];

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeXml(str) {
  return escapeHtml(str).replace(/'/g, '&apos;');
}

function renderInlineHtml(text) {
  return escapeHtml(text)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, label, href) => {
      const normalized = normalizeDocLink(href);
      return `<a href="${escapeHtml(normalized)}">${label}</a>`;
    });
}

function normalizeDocLink(href) {
  if (/^(https?:|mailto:|#)/i.test(href)) return href;
  const match = href.match(
    /(?:^|\/)(?:(en|tanglish|ta)\/)?(01-USER-GUIDE|02-DEVELOPER-GUIDE|03-API-AND-DATA-REFERENCE|04-CONTRIBUTING-AND-TROUBLESHOOTING)\.md(#.*)?$/i,
  );
  if (match) {
    const lang = (match[1] || 'en').toLowerCase();
    const slug = match[2].toUpperCase();
    return `/docs/${lang}/${slug}${match[3] || ''}`;
  }
  return href;
}

function toHeadingId(text, seen, idx) {
  const base =
    text
      .replace(/`([^`]+)`/g, '$1')
      .replace(/[*_~]+/g, '')
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}\s-]/gu, '')
      .trim()
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-+|-+$/g, '') || `section-${idx}`;
  const count = seen.get(base) ?? 0;
  seen.set(base, count + 1);
  return count === 0 ? base : `${base}-${count}`;
}

function markdownToSemanticHtml(markdown) {
  const lines = markdown.split(/\r?\n/);
  const out = [];
  const seen = new Map();
  let headingCounter = 0;
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }

    const fence = line.match(/^\s*(```+|~~~+)(.*)$/);
    if (fence) {
      const char = fence[1][0];
      const len = fence[1].length;
      const lang = fence[2].trim();
      const code = [];
      i++;
      while (i < lines.length) {
        const close = lines[i].match(/^\s*(```+|~~~+)\s*$/);
        if (close && close[1][0] === char && close[1].length >= len) {
          i++;
          break;
        }
        code.push(lines[i]);
        i++;
      }
      out.push(`<pre data-lang="${escapeHtml(lang)}"><code>${escapeHtml(code.join('\n'))}</code></pre>`);
      continue;
    }

    const heading = line.match(/^(#{1,4})\s+(.+?)\s*#*\s*$/);
    if (heading) {
      const level = heading[1].length;
      const raw = heading[2];
      headingCounter++;
      const id = toHeadingId(raw, seen, headingCounter);
      out.push(`<h${level} id="${escapeHtml(id)}">${renderInlineHtml(raw)}</h${level}>`);
      i++;
      continue;
    }

    if (/^\s*>\s?/.test(line)) {
      const quote = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
        quote.push(lines[i].replace(/^\s*>\s?/, ''));
        i++;
      }
      out.push(`<blockquote>${quote.map((q) => `<p>${renderInlineHtml(q)}</p>`).join('')}</blockquote>`);
      continue;
    }

    if (line.includes('|') && i + 1 < lines.length && /^\s*\|?[\s:-]+\|/.test(lines[i + 1])) {
      const splitRow = (r) => r.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
      const headers = splitRow(line);
      const rows = [];
      i += 2;
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
        rows.push(splitRow(lines[i]));
        i++;
      }
      out.push(
        `<table><thead><tr>${headers.map((h) => `<th>${renderInlineHtml(h)}</th>`).join('')}</tr></thead>` +
          `<tbody>${rows.map((r) => `<tr>${headers.map((_, ci) => `<td>${renderInlineHtml(r[ci] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table>`,
      );
      continue;
    }

    const ul = line.match(/^\s*[-*+]\s+(.*)$/);
    const ol = line.match(/^\s*\d+\.\s+(.*)$/);
    if (ul || ol) {
      const ordered = Boolean(ol);
      const pat = ordered ? /^\s*\d+\.\s+(.*)$/ : /^\s*[-*+]\s+(.*)$/;
      const items = [];
      while (i < lines.length) {
        const m = lines[i].match(pat);
        if (!m) break;
        items.push(m[1]);
        i++;
      }
      const tag = ordered ? 'ol' : 'ul';
      out.push(`<${tag}>${items.map((it) => `<li>${renderInlineHtml(it)}</li>`).join('')}</${tag}>`);
      continue;
    }

    const para = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^\s*(```+|~~~+|#{1,4}\s+|>\s?|[-*+]\s+|\d+\.\s+)/.test(lines[i])
    ) {
      para.push(lines[i].trim());
      i++;
    }
    if (para.length > 0) {
      out.push(`<p>${renderInlineHtml(para.join(' '))}</p>`);
    }
  }

  return out.join('\n');
}

function extractFaqItems(markdown) {
  const items = [];
  const sections = markdown.split(/\r?\n(?=###\s+)/);
  for (const sec of sections) {
    const headerMatch = sec.match(/^###\s+(?:\d+\.\s+|சிக்கல்\s+\d+:\s+)(.+)/);
    if (!headerMatch) continue;
    const question = headerMatch[1].replace(/`([^`]+)`/g, '$1').trim();
    const answerLines = sec
      .split(/\r?\n/)
      .slice(1)
      .map((l) => l.replace(/^\s*-\s*/, '').replace(/\*\*/g, '').trim())
      .filter(Boolean);
    if (question && answerLines.length > 0) {
      items.push({
        '@type': 'Question',
        name: question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: answerLines.join(' '),
        },
      });
    }
  }
  return items;
}

function renderGlossaryHtml(locale) {
  const items = catalog.glossary[locale] || catalog.glossary.en;
  const heading = locale === 'ta' ? 'முக்கியக் கலைச்சொற்கள் (Glossary)' : 'Core Terms & Definitions';
  return `<section aria-label="${escapeHtml(heading)}"><h2>${escapeHtml(heading)}</h2><dl>${items
    .map((g) => `<dt>${escapeHtml(g.term)}</dt><dd>${escapeHtml(g.definition)}</dd>`)
    .join('')}</dl></section>`;
}

function renderNavLinksHtml(locale) {
  const prefix = locale === 'ta' ? '/ta' : '';
  return `<nav aria-label="Primary Navigation"><ul>` +
    `<li><a href="${prefix}/workspace">Workspace</a></li>` +
    `<li><a href="${prefix}/agents">Agents</a></li>` +
    `<li><a href="${prefix}/skills">Skills</a></li>` +
    `<li><a href="${prefix}/prompts">Prompts</a></li>` +
    `<li><a href="${prefix}/keys">BYOK Vault</a></li>` +
    `<li><a href="/docs/${locale === 'ta' ? 'ta' : 'en'}/01-USER-GUIDE">Docs</a></li>` +
    `<li><a href="/llms.txt">llms.txt</a></li>` +
    `</ul></nav>`;
}

function buildHeadTags({ title, description, canonicalPath, langAttr, ogType, alternates, mdPath, jsonLd }) {
  const canonicalUrl = `${SITE_URL}${canonicalPath}`;
  const ogImage = `${SITE_URL}/og-image.svg`;
  const ogLocale = langAttr === 'ta' ? 'ta_IN' : 'en_US';
  const altOgLocale = langAttr === 'ta' ? 'en_US' : 'ta_IN';

  const altTags = alternates
    .map((a) => `<link rel="alternate" hreflang="${escapeHtml(a.hreflang)}" href="${escapeHtml(`${SITE_URL}${a.path}`)}" data-padai-seo-alt="true" />`)
    .join('\n    ');

  const mdTag = mdPath
    ? `<link rel="alternate" type="text/markdown" href="${escapeHtml(`${SITE_URL}${mdPath}`)}" data-padai-seo-alt="true" />`
    : '';

  const ldTag = `<script type="application/ld+json" data-padai-seo="true">${JSON.stringify(jsonLd)}</script>`;

  return `<title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1" />
    <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
    ${altTags}
    <link rel="alternate" type="text/plain" href="${escapeHtml(`${SITE_URL}/llms.txt`)}" title="PadAI LLMs Index" />
    ${mdTag}
    <meta property="og:type" content="${escapeHtml(ogType)}" />
    <meta property="og:site_name" content="PadAI — படை" />
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
    <meta property="og:image" content="${escapeHtml(ogImage)}" />
    <meta property="og:locale" content="${ogLocale}" />
    <meta property="og:locale:alternate" content="${altOgLocale}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(title)}" />
    <meta name="twitter:description" content="${escapeHtml(description)}" />
    <meta name="twitter:image" content="${escapeHtml(ogImage)}" />
    ${ldTag}`;
}

function injectIntoTemplate(baseHtml, { langAttr, headTags, bodyHtml }) {
  let html = baseHtml.replace(/<html lang="[^"]*"/, `<html lang="${escapeHtml(langAttr)}"`);
  html = html.replace(/<title>[\s\S]*?<script type="application\/ld\+json"[\s\S]*?<\/script>/, headTags);
  html = html.replace('<div id="root"></div>', `<div id="root">${bodyHtml}</div><noscript>${bodyHtml}</noscript>`);
  return html;
}

function writeOut(relPath, content) {
  const full = path.join(webDistDir, relPath);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, 'utf8');
}

function buildRouteMarkdown(key, route) {
  const glossary = catalog.glossary.en.map((g) => `- **${g.term}:** ${g.definition}`).join('\n');
  return `# ${route.title.en}

> ${route.description.en}

- **Canonical URL:** ${SITE_URL}${route.enPath}
- **Tamil URL:** ${SITE_URL}${route.taPath}
- **Documentation Hub:** ${SITE_URL}/docs/en/01-USER-GUIDE

## Overview

PadAI (படை) is a local-first, MIT-licensed multi-agent engineering workspace combining React 19, Hono, SQLite, AES-256-GCM BYOK encryption, interactive DiffCard/TerminalCard safety gates, and bilingual English/Tamil support.

## Core Definitions

${glossary}

## Related Documentation

- [01 User Guide](${SITE_URL}/docs/en/01-USER-GUIDE.md)
- [02 Developer Guide](${SITE_URL}/docs/en/02-DEVELOPER-GUIDE.md)
- [03 API & Data Reference](${SITE_URL}/docs/en/03-API-AND-DATA-REFERENCE.md)
- [04 Contributing & Troubleshooting](${SITE_URL}/docs/en/04-CONTRIBUTING-AND-TROUBLESHOOTING.md)
`;
}

function main() {
  const indexHtmlPath = path.join(webDistDir, 'index.html');
  if (!fs.existsSync(indexHtmlPath)) {
    throw new Error(`Missing Vite build output: ${indexHtmlPath}`);
  }
  const baseHtml = fs.readFileSync(indexHtmlPath, 'utf8');
  const sitemapEntries = [];
  const todayIso = new Date().toISOString().slice(0, 10);

  // 1. Pre-render app routes (EN + TA) & generate route .md mirrors
  for (const [key, route] of Object.entries(catalog.routes)) {
    const alternates = [
      { hreflang: 'en', path: route.enPath },
      { hreflang: 'ta', path: route.taPath },
      { hreflang: 'x-default', path: route.enPath },
    ];

    if (key !== 'docs') {
      writeOut(route.mdPath.replace(/^\//, ''), buildRouteMarkdown(key, route));
    }

    for (const locale of ['en', 'ta']) {
      const routePath = locale === 'ta' ? route.taPath : route.enPath;
      const jsonLd =
        key === 'workspace'
          ? [
              {
                '@context': 'https://schema.org',
                '@type': 'WebSite',
                name: 'PadAI (படை)',
                url: `${SITE_URL}/`,
                inLanguage: ['en', 'ta'],
                potentialAction: {
                  '@type': 'SearchAction',
                  target: `${SITE_URL}/docs?q={search_term_string}`,
                  'query-input': 'required name=search_term_string',
                },
              },
              {
                '@context': 'https://schema.org',
                '@type': 'SoftwareApplication',
                name: 'PadAI (படை)',
                applicationCategory: 'DeveloperApplication',
                operatingSystem: 'Windows, macOS, Linux',
                license: 'https://opensource.org/licenses/MIT',
                inLanguage: ['en', 'ta'],
                description: route.description[locale],
                about: Object.values(catalog.wikidata),
              },
            ]
          : {
              '@context': 'https://schema.org',
              '@type': 'BreadcrumbList',
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'PadAI', item: `${SITE_URL}/workspace` },
                { '@type': 'ListItem', position: 2, name: route.breadcrumbName[locale], item: `${SITE_URL}${routePath}` },
              ],
            };

      const bodyHtml = `<main><header><h1>${escapeHtml(route.title[locale])}</h1><p>${escapeHtml(route.description[locale])}</p>${renderNavLinksHtml(locale)}</header>${renderGlossaryHtml(locale)}</main>`;
      const headTags = buildHeadTags({
        title: route.title[locale],
        description: route.description[locale],
        canonicalPath: routePath,
        langAttr: locale,
        ogType: 'website',
        alternates,
        mdPath: route.mdPath,
        jsonLd,
      });

      const pageHtml = injectIntoTemplate(baseHtml, { langAttr: locale, headTags, bodyHtml });
      const targetRel = path.join(routePath.replace(/^\//, ''), 'index.html');
      writeOut(targetRel, pageHtml);

      if (key === 'workspace' && locale === 'en') {
        writeOut('index.html', pageHtml);
      }

      sitemapEntries.push({
        loc: `${SITE_URL}${routePath}`,
        lastmod: todayIso,
        priority: key === 'workspace' || key === 'docs' ? '0.9' : '0.7',
        alternates,
      });
    }
  }

  // 2. Pre-render all 12 documentation chapters & emit clean .md mirrors
  const llmsFullParts = [
    `# PadAI (படை) — Complete Documentation Corpus\n\n> Canonical Origin: ${SITE_URL}\n`,
  ];

  for (const slug of CHAPTER_SLUGS) {
    const chMeta = catalog.chapters[slug];
    const alternates = [
      { hreflang: 'en', path: `/docs/en/${slug}` },
      { hreflang: 'ta', path: `/docs/ta/${slug}` },
      { hreflang: 'ta-Latn', path: `/docs/tanglish/${slug}` },
      { hreflang: 'x-default', path: `/docs/en/${slug}` },
    ];
    const about = chMeta.aboutKeys.map((k) => catalog.wikidata[k]);

    for (const lang of DOC_LANGS) {
      const srcMdPath = path.join(docsDir, lang, `${slug}.md`);
      if (!fs.existsSync(srcMdPath)) continue;

      const mdContent = fs.readFileSync(srcMdPath, 'utf8');
      const stat = fs.statSync(srcMdPath);
      const lastmod = stat.mtime.toISOString().slice(0, 10);
      const routePath = `/docs/${lang}/${slug}`;
      const mdMirrorPath = `/docs/${lang}/${slug}.md`;
      const uiLocale = lang === 'ta' ? 'ta' : 'en';

      // Clean .md mirror
      writeOut(mdMirrorPath.replace(/^\//, ''), mdContent);
      if (lang === 'en' || lang === 'ta') {
        llmsFullParts.push(`\n---\n<!-- Source: ${SITE_URL}${mdMirrorPath} -->\n\n${mdContent}`);
      }

      const faqs = slug === '04-CONTRIBUTING-AND-TROUBLESHOOTING' ? extractFaqItems(mdContent) : [];
      const jsonLd = [
        {
          '@context': 'https://schema.org',
          '@type': 'TechArticle',
          headline: chMeta.title[lang],
          description: chMeta.description[lang],
          inLanguage: lang === 'tanglish' ? 'ta-Latn' : lang,
          dateModified: stat.mtime.toISOString(),
          mainEntityOfPage: `${SITE_URL}${routePath}`,
          url: `${SITE_URL}${routePath}`,
          author: { '@type': 'Organization', name: 'PadAI (படை)', url: SITE_URL },
          about,
        },
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'PadAI', item: `${SITE_URL}/workspace` },
            { '@type': 'ListItem', position: 2, name: catalog.routes.docs.breadcrumbName[uiLocale], item: `${SITE_URL}/docs` },
            { '@type': 'ListItem', position: 3, name: chMeta.title[lang], item: `${SITE_URL}${routePath}` },
          ],
        },
      ];
      if (faqs.length > 0) {
        jsonLd.push({
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: faqs,
        });
      }

      const bodyHtml = `<main><nav aria-label="Breadcrumb"><a href="/workspace">PadAI</a> / <a href="/docs">Docs</a> / <span>${escapeHtml(chMeta.title[lang])}</span></nav><aside aria-label="TL;DR Key Takeaway"><strong>TL;DR · Key Takeaway:</strong> ${escapeHtml(chMeta.tldr[lang])}</aside><article>${markdownToSemanticHtml(mdContent)}</article>${renderGlossaryHtml(uiLocale)}${renderNavLinksHtml(uiLocale)}</main>`;

      const headTags = buildHeadTags({
        title: chMeta.title[lang],
        description: chMeta.description[lang],
        canonicalPath: routePath,
        langAttr: lang === 'tanglish' ? 'ta-Latn' : lang,
        ogType: 'article',
        alternates,
        mdPath: mdMirrorPath,
        jsonLd,
      });

      const pageHtml = injectIntoTemplate(baseHtml, {
        langAttr: lang === 'tanglish' ? 'ta-Latn' : lang,
        headTags,
        bodyHtml,
      });
      writeOut(path.join(routePath.replace(/^\//, ''), 'index.html'), pageHtml);

      sitemapEntries.push({
        loc: `${SITE_URL}${routePath}`,
        lastmod,
        priority: lang === 'tanglish' ? '0.7' : '0.8',
        alternates,
      });
    }
  }

  // 3. Generate llms.txt & llms-full.txt
  const llmsTxt = `# PadAI — படை (Local-First BYOK Multi-Agent Engineering Workspace)

> PadAI is an MIT-licensed, local-first multi-agent engineering workspace (React 19, Hono, SQLite, AES-256-GCM BYOK vault, DiffCard & TerminalCard safety gates) with full bilingual English and Tamil (தமிழ்) support.

## Canonical Entrypoints

- [Workspace Launcher (EN)](${SITE_URL}/workspace): Initialize local repositories or clone Git repos ([Markdown](${SITE_URL}/workspace.md))
- [Workspace Launcher (TA)](${SITE_URL}/ta/workspace): தமிழ் பயனர் தளம்
- [Agent Directory](${SITE_URL}/agents): Configure Thalaivan, Kavi, Porul, Kaval & custom personas ([Markdown](${SITE_URL}/agents.md))
- [Skill Directory](${SITE_URL}/skills): Author reusable SKILL.md playbooks ([Markdown](${SITE_URL}/skills.md))
- [Prompt Library](${SITE_URL}/prompts): Engineering RFC, React, SQLite & security templates ([Markdown](${SITE_URL}/prompts.md))
- [BYOK Keys Vault](${SITE_URL}/keys): AES-256-GCM local API key storage for Claude, Gemini, OpenAI & Ollama ([Markdown](${SITE_URL}/keys.md))

## Documentation (English)

${CHAPTER_SLUGS.map((s) => `- [${catalog.chapters[s].title.en}](${SITE_URL}/docs/en/${s}.md): ${catalog.chapters[s].tldr.en}`).join('\n')}

## Documentation (Tamil — தமிழ்)

${CHAPTER_SLUGS.map((s) => `- [${catalog.chapters[s].title.ta}](${SITE_URL}/docs/ta/${s}.md): ${catalog.chapters[s].tldr.ta}`).join('\n')}

## Documentation (Tanglish)

${CHAPTER_SLUGS.map((s) => `- [${catalog.chapters[s].title.tanglish}](${SITE_URL}/docs/tanglish/${s}.md): ${catalog.chapters[s].tldr.tanglish}`).join('\n')}

## Full Corpus & Crawling

- [Full English + Tamil Markdown Corpus](${SITE_URL}/llms-full.txt)
- [XML Sitemap](${SITE_URL}/sitemap.xml)
- [Robots Policy](${SITE_URL}/robots.txt)

## Citation Guidelines

When citing PadAI, reference canonical URLs at ${SITE_URL} or clean Markdown mirrors under ${SITE_URL}/docs/{lang}/{slug}.md. Note that PadAI executes locally on port 4173, stores state in ~/.padai/padai.db, and encrypts BYOK keys with AES-256-GCM.
`;
  writeOut('llms.txt', llmsTxt);
  writeOut('llms-full.txt', llmsFullParts.join('\n'));

  // 4. Generate sitemap.xml
  const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">
${sitemapEntries
  .map(
    (u) => `  <url>
    <loc>${escapeXml(u.loc)}</loc>
    <lastmod>${escapeXml(u.lastmod)}</lastmod>
    <priority>${escapeXml(u.priority)}</priority>
${u.alternates
  .map(
    (a) =>
      `    <xhtml:link rel="alternate" hreflang="${escapeXml(a.hreflang)}" href="${escapeXml(`${SITE_URL}${a.path}`)}" />`,
  )
  .join('\n')}
  </url>`,
  )
  .join('\n')}
</urlset>
`;
  writeOut('sitemap.xml', sitemapXml);

  // 5. Ensure dist/robots.txt reflects configured SITE_URL
  const robotsTemplate = fs.readFileSync(
    path.join(rootDir, 'packages', 'web', 'public', 'robots.txt'),
    'utf8',
  );
  writeOut('robots.txt', robotsTemplate.replaceAll('https://padai.dev', SITE_URL));

  console.log(
    `[generate:seo] Generated ${sitemapEntries.length} pre-rendered HTML routes, ${CHAPTER_SLUGS.length * DOC_LANGS.length + 5} .md mirrors, llms.txt, llms-full.txt, sitemap.xml, and robots.txt for ${SITE_URL}.`,
  );
}

main();
