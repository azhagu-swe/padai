import type { Server } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { eq } from 'drizzle-orm';
import { WebSocketServer } from 'ws';
import { createApp } from './app.js';
import { resolveServerLocale } from './i18n/index.js';
import { db } from './db/index.js';
import { workspaces } from './db/schema.js';
import { attachTerminalSocket } from './services/terminal.js';
import { workspaceWatchers } from './services/workspace-fs.js';
import { wsHub } from './services/ws-hub.js';

export function startServer(port = Number(process.env.PORT) || 4173): Promise<Server> {
  const app = createApp();

  return new Promise((resolve) => {
    const server = serve(
      {
        fetch: app.fetch,
        port,
        hostname: '0.0.0.0',
      },
      () => {
        resolve(server as unknown as Server);
      },
    );

    const wss = new WebSocketServer({ noServer: true });
    const termWss = new WebSocketServer({ noServer: true });

    (server as unknown as Server).on('upgrade', (request, socket, head) => {
      const url = new URL(request.url || '/', `http://localhost:${port}`);
      if (url.pathname === '/ws') {
        wss.handleUpgrade(request, socket, head, (ws) => {
          const workspaceId = url.searchParams.get('workspaceId') || undefined;
          wsHub.register(ws, workspaceId);
        });
      } else if (url.pathname === '/ws/terminal') {
        termWss.handleUpgrade(request, socket, head, (ws) => {
          const workspaceId = url.searchParams.get('workspaceId') || '';
          const locale = resolveServerLocale(url.searchParams.get('lang'));
          const row = workspaceId
            ? db.select().from(workspaces).where(eq(workspaces.id, workspaceId)).get()
            : null;
          const cwd = row?.rootPath || process.cwd();
          attachTerminalSocket(ws, cwd, locale);
        });
      } else {
        socket.destroy();
      }
    });

    const shutdown = () => {
      workspaceWatchers.closeAll();
      wss.close();
      termWss.close();
    };
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
  });
}

// Auto-start when run directly (`node dist/index.js` or `tsx watch src/index.ts`)
const isDirectRun =
  Boolean(process.argv[1]) &&
  path.resolve(fileURLToPath(import.meta.url)).toLowerCase() ===
    path.resolve(process.argv[1]).toLowerCase();
if (isDirectRun) {
  const port = Number(process.env.PORT) || 4173;
  void startServer(port).then(() => {
    console.log(`PadAI Server listening on http://localhost:${port}`);
  });
}
