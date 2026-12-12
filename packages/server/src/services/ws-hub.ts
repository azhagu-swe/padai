import type { WebSocket } from 'ws';

export type WsServerEvent =
  | { type: 'agent:status'; workspaceId: string; agentId: string; agentName: string; status: 'idle' | 'thinking' | 'coding' }
  | { type: 'chat:chunk'; workspaceId: string; channel: string; messageId: string; agentId: string; agentName: string; agentColor: string; delta: string }
  | { type: 'chat:message'; workspaceId: string; channel: string; message: unknown }
  | { type: 'chat:handoff'; workspaceId: string; channel: string; fromAgent: string; toAgent: string; reason: string }
  | { type: 'fs:changed'; workspaceId: string; event: string; path: string }
  | { type: 'clone:progress'; cloneId: string; stage: string; progress: number; message: string }
  | { type: 'clone:done'; cloneId: string; workspaceId: string }
  | { type: 'clone:error'; cloneId: string; error: string };

class WsHub {
  private clients = new Set<{ ws: WebSocket; workspaceId?: string }>();

  register(ws: WebSocket, workspaceId?: string): void {
    const entry = { ws, workspaceId };
    this.clients.add(entry);
    ws.on('close', () => {
      this.clients.delete(entry);
    });
    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as { type?: string; workspaceId?: string };
        if (msg.type === 'subscribe' && msg.workspaceId) {
          entry.workspaceId = msg.workspaceId;
        }
      } catch {
        // Ignore malformed client messages
      }
    });
  }

  broadcast(event: WsServerEvent): void {
    if (this.clients.size === 0) return;
    const eventWorkspaceId = 'workspaceId' in event ? event.workspaceId : undefined;
    let payload: string | null = null;
    for (const client of this.clients) {
      if (client.ws.readyState !== 1) continue;
      if (eventWorkspaceId && client.workspaceId && client.workspaceId !== eventWorkspaceId) {
        continue;
      }
      if (payload === null) payload = JSON.stringify(event);
      client.ws.send(payload);
    }
  }
}

export const wsHub = new WsHub();
