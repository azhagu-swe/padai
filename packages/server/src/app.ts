import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { resolveRequestLocale, tServer } from './i18n/index.js';
import { ensureSeedData } from './db/seed.js';
import { agentsRouter } from './routes/agents.js';
import { byokRouter } from './routes/byok.js';
import { docsRouter } from './routes/docs.js';
import { promptsRouter } from './routes/prompts.js';
import { skillsRouter } from './routes/skills.js';
import { workspacesRouter } from './routes/workspaces.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  ensureSeedData();
  const app = new Hono();

  app.use('/api/*', cors());

  app.onError((err, c) => {
    const locale = resolveRequestLocale(c);
    console.error('[PadAI API Error]', err);
    return c.json(
      {
        error: err instanceof Error ? err.message : tServer(locale, 'errors.internalServer'),
      },
      500,
    );
  });

  app.get('/api/health', (c) =>
    c.json({ ok: true, name: 'PadAI', version: '1.0.0', timestamp: Date.now() }),
  );

  app.route('/api/skills', skillsRouter);
  app.route('/api/agents', agentsRouter);
  app.route('/api/prompts', promptsRouter);
  app.route('/api/byok', byokRouter);
  app.route('/api/docs', docsRouter);
  app.route('/api/workspaces', workspacesRouter);

  // Serve built web bundle when running in production / via `padai start`
  const shouldServeStatic =
    Boolean(process.env.PADAI_WEB_DIST) || process.env.NODE_ENV === 'production';
  const webDist =
    process.env.PADAI_WEB_DIST || path.resolve(__dirname, '..', '..', 'web', 'dist');

  if (shouldServeStatic && fs.existsSync(webDist)) {
    const resolvedWebDist = path.resolve(webDist);
    const relRoot = (path.relative(process.cwd(), resolvedWebDist) || '.').replace(/\\/g, '/');
    const indexHtmlPath = path.join(resolvedWebDist, 'index.html');
    const cachedIndexHtml = fs.existsSync(indexHtmlPath)
      ? fs.readFileSync(indexHtmlPath, 'utf8')
      : null;
    const prerenderCache = new Map<string, string>();

    app.use('/*', async (c, next) => {
      if (c.req.path.endsWith('.md')) {
        const relMd = c.req.path.replace(/^\/+/, '');
        const candidate = path.resolve(resolvedWebDist, relMd);
        const relCheck = path.relative(resolvedWebDist, candidate);
        if (!relCheck.startsWith('..') && !path.isAbsolute(relCheck) && fs.existsSync(candidate)) {
          const md = fs.readFileSync(candidate, 'utf8');
          return c.text(md, 200, { 'Content-Type': 'text/markdown; charset=utf-8' });
        }
      }
      await next();
    });

    app.use('/*', serveStatic({ root: relRoot }));
    app.get('*', (c) => {
      const cleanRel = c.req.path.replace(/^\/+|\/+$/g, '');
      if (cleanRel) {
        const cachedRoute = prerenderCache.get(cleanRel);
        if (cachedRoute !== undefined) {
          return c.html(cachedRoute);
        }
        const routeHtmlPath = path.resolve(resolvedWebDist, cleanRel, 'index.html');
        const relCheck = path.relative(resolvedWebDist, routeHtmlPath);
        if (
          !relCheck.startsWith('..') &&
          !path.isAbsolute(relCheck) &&
          fs.existsSync(routeHtmlPath)
        ) {
          const html = fs.readFileSync(routeHtmlPath, 'utf8');
          if (prerenderCache.size < 64) prerenderCache.set(cleanRel, html);
          return c.html(html);
        }
      }
      if (cachedIndexHtml !== null) {
        return c.html(cachedIndexHtml);
      }
      return c.notFound();
    });
  }

  return app;
}
