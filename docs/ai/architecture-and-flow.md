# Architecture & Cross-Package Flow

## End-to-End Topology

```text
+-------------------+   HTTP /api/* & WS /ws, /ws/terminal   +-------------------------+
| @padai/web (SPA)  | -------------------------------------> | @padai/server (Hono+ws) |
| Vite :5173 (dev)  | <------------------------------------- | Port :4173 (+static UI) |
+-------------------+   JSON DTOs + WsServerEvent stream     +------------+------------+
                                                                          |
          +------------------------+------------------------+-------------+
          |                        |                        |
          v                        v                        v
  SQLite (~/.padai/padai.db)  BYOK Vault (.secret.key)  Target Repo FS & Git
  skills, agents, prompts,    AES-256-GCM + AI SDK     chokidar, simple-git,
  workspaces, byok, messages  Anthropic/Google/OAI/Oll PTY powershell / sh
```

## Stage 2 Dual-Mode Bootstrapper Trace

1. **Scan (`POST /api/workspaces/:id/scan`):** `WorkspaceSetupPage.tsx` invokes `scanner.ts:scanWorkspace` (respecting `.gitignore`/`.aiignore`, ignoring `.git`, `.DS_Store`, `Thumbs.db`, `.padai`). Updates `workspaces.mode` (`existing` | `greenfield`) & `repo_profile_json`.
2. **Mode A (`existing`, `ModeAExistingView.tsx`):** Shows `RepoProfile` badges + `SuggestedSquadGrid` (deterministic role map, optionally refined by BYOK `generateObject`). Submit calls `POST /api/workspaces/:id/bootstrap/agents` to insert workspace-scoped agents (`is_auto_generated = 1`) bound to matching `skills`.
3. **Mode B (`greenfield`, `ModeBGreenfieldView.tsx`):** Discovery form calls `POST /api/workspaces/:id/bootstrap/greenfield` (`bootstrapper.ts:generateGreenfieldBundle`) returning 4 docs (`docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`, `AGENTS.md`) + starter `suggestedAgents` in memory. Approved `DiffCard` files write via `POST /api/workspaces/:id/files/apply` -> `writeWorkspaceFile`, then provision starter agents.

## Request -> Orchestration -> UI Trace

1. **Chat Trigger:** `WorkspaceCommandCenter.tsx` -> `POST /api/workspaces/:id/chat` (`workspaces.ts:296`) -> returns HTTP `202`, invokes `orchestrator.ts:runOrchestration` async.
2. **Routing & Stream:** `runOrchestration` resolves workspace, squad agents, attached skills, BYOK credentials (`getCredentialForProvider`), and tools (`propose_diff`, `propose_terminal`, `read_file`, `delegate_agent` in `orchestrator.ts`), then emits:
   - `wsHub.broadcast({ type: 'agent:status', ... })`
   - `wsHub.broadcast({ type: 'chat:chunk', delta, ... })`
   - `wsHub.broadcast({ type: 'chat:message', message })` (persisted in `messages` table)
3. **Human-in-the-Loop Gates (`safetyMode === 'ask'`):**
   - `DiffCard` accept -> `POST /api/workspaces/:id/artifacts/diff` -> `workspace-fs.ts:writeWorkspaceFile` -> `chokidar` emits `fs:changed` -> Web refreshes `FileTreePanel`.
   - `TerminalCard` run -> `POST /api/workspaces/:id/artifacts/terminal` -> `execAsync` in `ws.rootPath` (30s timeout, 512 KB buffer) -> persisted result on artifact.
   - Live shell (`InspectorPanel` / `WebTerminal.tsx`) -> `WS /ws/terminal?workspaceId=...` -> `terminal.ts:attachTerminalSocket` spawns interactive `powershell.exe` (win32) or `$SHELL`.

## Cross-Package Change-Coupling Matrix

| If You Change... | Must Update / Verify... |
| :--- | :--- |
| `packages/server/src/db/schema.ts` | Inline `CREATE TABLE` DDL in `packages/server/src/db/index.ts` + `hydrate*()` in `routes/*` + `packages/web/src/types/padai.ts` |
| `packages/server/src/db/seed.ts` | `packages/server/src/__tests__/server.test.ts` count assertions + run `pnpm db:seed` |
| `packages/server/src/services/{scanner,bootstrapper}.ts` | `packages/web/src/types/padai.ts` + `packages/web/src/lib/api.ts` + `WorkspaceSetupPage.tsx` |
| `packages/server/src/routes/*.ts` | `packages/web/src/lib/api.ts` + `packages/web/src/types/padai.ts` + `server.test.ts` |
| `packages/server/src/services/ws-hub.ts` (`WsServerEvent`) | `packages/web/src/pages/WorkspaceCommandCenter.tsx` + `WorkspaceInitPage.tsx` (clone events) |
| `MessageArtifact` in `orchestrator.ts` | `DiffCard.tsx` / `TerminalCard.tsx` / `packages/web/src/types/padai.ts` |
| `packages/web` production build / routing | Rebuild `@padai/web` (`pnpm build`) so `bin/padai.mjs start` serves fresh `packages/web/dist` |
