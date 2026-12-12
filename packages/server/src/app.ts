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
    const relRoot = (path.relative(process.cwd(), webDist) || '.').replace(/\\/g, '/');
    const indexHtmlPath = path.join(webDist, 'index.html');
    const cachedIndexHtml = fs.existsSync(indexHtmlPath)
      ? fs.readFileSync(indexHtmlPath, 'utf8')
      : null;

    app.use('/*', serveStatic({ root: relRoot }));
    app.get('*', (c) => {
      if (cachedIndexHtml !== null) {
        return c.html(cachedIndexHtml);
      }
      return c.notFound();
    });
  }

  return app;
}
