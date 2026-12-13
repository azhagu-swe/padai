# `@padai/server` — Agent Guide

Backend API, WebSocket hub, SQLite (`better-sqlite3` + Drizzle), BYOK AES-256-GCM vault, and Vercel AI SDK orchestrator.

## Stack & Entrypoints

- **Runtime:** Node 22+ ESM (`NodeNext`), Hono (`src/app.ts`), `ws` (`src/index.ts`), Drizzle ORM (`src/db/index.ts`).
- **Entrypoints:**
  - HTTP/WS bootstrap: `packages/server/src/index.ts:startServer`
  - App factory & routers: `packages/server/src/app.ts:createApp`
  - DB bootstrap & DDL: `packages/server/src/db/index.ts:db`

## Filtered Commands

```powershell
pnpm --filter @padai/server typecheck
pnpm --filter @padai/server build
pnpm --filter @padai/server dev
pnpm --filter @padai/server test
pnpm --filter @padai/server test -- -t "prompts"
pnpm --filter @padai/server seed
```

## Golden Path Map

| Task | Canonical Anchor |
| :--- | :--- |
| New REST route | `packages/server/src/routes/prompts.ts` + mount in `src/app.ts` |
| DB table / column | `packages/server/src/db/schema.ts` + `CREATE TABLE` DDL & `ensureColumnMigrations` in `src/db/index.ts` |
| Built-in seed data | `packages/server/src/db/seed.ts:ensureSeedData` (`BUILTIN_*`) |
| Workspace bootstrapper | `src/services/scanner.ts:scanWorkspace` & `src/services/bootstrapper.ts:generateGreenfieldBundle` |
| AI provider / model | `packages/server/src/services/ai-providers.ts:PROVIDER_CATALOG` |
| Agent tool / handoff | `packages/server/src/services/orchestrator.ts:runOrchestration` |
| WS server event | `packages/server/src/services/ws-hub.ts:WsServerEvent` |
| Integration test | `packages/server/src/__tests__/server.test.ts` |

## Local Gotchas & Blast Radius

- **`.js` Extensions Required:** `tsconfig.json` uses `moduleResolution: "NodeNext"`. All relative TS imports must use `.js` suffixes (`../db/index.js`).
- **Dual Schema & Migration:** Modifying `src/db/schema.ts` requires updating both the inline `sqlite.exec(...)` DDL and `ensureColumnMigrations` (`PRAGMA table_info` + `ALTER TABLE ADD COLUMN`) in `src/db/index.ts`.
- **Test DB Isolation:** Set `process.env.PADAI_HOME` and `process.env.PADAI_DB_PATH` *before* dynamically importing `src/app.ts` (see `server.test.ts`).
- **Path Traversal Guard:** Never read/write user workspace files directly via `fs`; use `src/services/workspace-fs.ts:resolveSafeWorkspacePath`.
- **Oversized File Warning:** `src/services/orchestrator.ts`, `src/services/scanner.ts`, `src/routes/workspaces.ts`, and `src/db/seed.ts` exceed 400 lines; read targeted line ranges only.
- **Unused Dep Note:** `@modelcontextprotocol/sdk` is in `package.json` but unimported (`[UNVERIFIED]` future feature).
- **Blast Radius:** Changing API DTOs, routes, or `WsServerEvent` impacts `packages/web/src/lib/api.ts`, `packages/web/src/types/padai.ts`, and `WorkspaceCommandCenter.tsx`. Changing `dist/` layout breaks `bin/padai.mjs`.
