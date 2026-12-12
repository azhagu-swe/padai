#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const webDistDir = path.join(rootDir, 'packages', 'web', 'dist');

function collectHtmlFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectHtmlFiles(full, out);
    } else if (entry.name.endsWith('.html')) {
      out.push(full);
    }
  }
  return out;
}

function assert(cond, msg, errors) {
  if (!cond) errors.push(msg);
}

function main() {
  const errors = [];
  if (!fs.existsSync(webDistDir)) {
    console.error(`[verify:seo] Missing build directory: ${webDistDir}`);
    process.exit(1);
  }

  for (const reqFile of ['robots.txt', 'sitemap.xml', 'llms.txt', 'llms-full.txt', 'og-image.svg', 'favicon.svg']) {
    assert(fs.existsSync(path.join(webDistDir, reqFile)), `Missing required SEO artifact: ${reqFile}`, errors);
  }

  const faviconSvg = fs.readFileSync(path.join(webDistDir, 'favicon.svg'), 'utf8');
  assert(/<title[\s>]/.test(faviconSvg) && /<desc[\s>]/.test(faviconSvg), 'favicon.svg missing <title> or <desc>', errors);

  const ogSvg = fs.readFileSync(path.join(webDistDir, 'og-image.svg'), 'utf8');
  assert(/<title[\s>]/.test(ogSvg) && /<desc[\s>]/.test(ogSvg), 'og-image.svg missing <title> or <desc>', errors);

  const sitemapXml = fs.readFileSync(path.join(webDistDir, 'sitemap.xml'), 'utf8');
  assert(sitemapXml.includes('xmlns:xhtml="http://www.w3.org/1999/xhtml"'), 'sitemap.xml missing xhtml namespace', errors);

  const htmlFiles = collectHtmlFiles(webDistDir);
  assert(htmlFiles.length >= 24, `Expected >=24 pre-rendered HTML files, found ${htmlFiles.length}`, errors);

  for (const file of htmlFiles) {
    const rel = path.relative(webDistDir, file).replace(/\\/g, '/');
    const html = fs.readFileSync(file, 'utf8');

    const titleMatch = html.match(/<title>([^<]+)<\/title>/);
    assert(Boolean(titleMatch && titleMatch[1].trim().length >= 20 && titleMatch[1].trim().length <= 75), `${rel}: invalid <title>`, errors);

    const descMatch = html.match(/<meta\s+name="description"\s+content="([^"]+)"/);
    assert(Boolean(descMatch && descMatch[1].trim().length >= 60 && descMatch[1].trim().length <= 185), `${rel}: invalid meta description`, errors);

    assert(/<link\s+rel="canonical"\s+href="https?:\/\/[^"]+"/.test(html), `${rel}: missing canonical link`, errors);
    assert(/hreflang="en"/.test(html) && /hreflang="ta"/.test(html) && /hreflang="x-default"/.test(html), `${rel}: missing bilingual hreflang tags`, errors);

    const mdAlt = html.match(/<link\s+rel="alternate"\s+type="text\/markdown"\s+href="https?:\/\/[^/]+([^"]+)"/);
    assert(Boolean(mdAlt), `${rel}: missing alternate text/markdown link`, errors);
    if (mdAlt) {
      const mdFile = path.join(webDistDir, mdAlt[1].replace(/^\//, ''));
      assert(fs.existsSync(mdFile), `${rel}: broken markdown mirror target ${mdAlt[1]}`, errors);
    }

    // Validate zero-JS semantic HTML inside #root
    assert(/<div id="root"><main>[\s\S]*<h1[\s>]/.test(html), `${rel}: #root lacks pre-rendered <main> and <h1>`, errors);

    // Validate all JSON-LD blocks
    const ldBlocks = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)];
    assert(ldBlocks.length > 0, `${rel}: missing JSON-LD script`, errors);
    for (const block of ldBlocks) {
      try {
        const parsed = JSON.parse(block[1]);
        const list = Array.isArray(parsed) ? parsed : [parsed];
        for (const item of list) {
          assert(Boolean(item['@context'] && item['@type']), `${rel}: JSON-LD item missing @context/@type`, errors);
        }
      } catch (err) {
        errors.push(`${rel}: invalid JSON-LD (${err.message})`);
      }
    }

    // Validate internal href="/..." links inside #root
    const rootMatch = html.match(/<div id="root">([\s\S]*?)<\/div><noscript>/);
    if (rootMatch) {
      for (const linkMatch of rootMatch[1].matchAll(/href="(\/[^"#?]+)"/g)) {
        const target = linkMatch[1].replace(/^\//, '');
        const asIndex = path.join(webDistDir, target, 'index.html');
        const asFile = path.join(webDistDir, target);
        assert(fs.existsSync(asIndex) || fs.existsSync(asFile), `${rel}: broken internal link /${target}`, errors);
      }
    }
  }

  if (errors.length > 0) {
    console.error(`[verify:seo] FAILED (${errors.length} issue(s)):\n- ${errors.join('\n- ')}`);
    process.exit(1);
  }

  console.log(`[verify:seo] OK — ${htmlFiles.length} pre-rendered routes, JSON-LD schemas, hreflang, .md mirrors, llms.txt, sitemap.xml & robots.txt verified.`);
}

main();
