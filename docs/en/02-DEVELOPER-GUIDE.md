# 02. Developer Guide — Architecture & Internals

> **Language:** **English** | [Tanglish](../tanglish/02-DEVELOPER-GUIDE.md) | [தமிழ்](../ta/02-DEVELOPER-GUIDE.md)
> **Navigation:** [← Previous: User Guide](01-USER-GUIDE.md) | [Next: API & Data Reference →](03-API-AND-DATA-REFERENCE.md)

This guide explains how PadAI (**படை**) is structured across its `pnpm` workspace packages, how requests flow from React through Hono to SQLite and LLM providers, and what architectural invariants keep the monorepo clean.

---

## 1. Monorepo Topology & Workspace Isolation

### Theory
PadAI is a TypeScript ESM monorepo managed with `pnpm-workspace.yaml` and a shared `tsconfig.base.json`. It intentionally separates the backend (`@padai/server`), frontend (`@padai/web`), and CLI launcher (`bin/padai.mjs`) with strict boundary checks (`scripts/check-boundaries.mjs`):

- **Zero cross-workspace relative imports:** `packages/web` never imports `../../server/...` and vice versa.
- **Manual DTO contract sync:** Server shapes in `packages/server/src/db/schema.ts`, `routes/*.ts`, and `services/orchestrator.ts` are mirrored in `packages/web/src/types/padai.ts` and `packages/web/src/lib/api.ts`.
- **ESM `.js` specifiers (`NodeNext`):** All relative imports inside `packages/server/src/**` use `.js` extensions (e.g., `import { db } from '../db/index.js';`).
- **Compiled CLI entrypoint:** `bin/padai.mjs` imports compiled `packages/server/dist/{index,db/seed}.js` and sets `PADAI_WEB_DIST` to `packages/web/dist`.

```text
padai/
├── bin/padai.mjs                  # CLI binary (`padai start`, `padai seed`)
├── scripts/
│   ├── check-boundaries.mjs       # Workspace isolation & boundary enforcement
│   └── verify-agent.mjs           # Fast scoped typecheck + test harness
├── packages/
│   ├── server/                    # @padai/server (Hono + ws + Drizzle + better-sqlite3 + AI SDK)
│   └── web/                       # @padai/web (React 19 + Vite + Tailwind v4 + TanStack Query + Zustand)
└── docs/
    ├── ai/                        # Token-dense agent context docs
    ├── en/ | tanglish/ | ta/      # Multi-language documentation guides
```

### Practice
Verify workspace boundaries and run scoped checks from the repository root:

```powershell
pnpm check:boundaries
pnpm verify:agent --all
```

> [!IMPORTANT]
> Never run `vite` (`pnpm dev:web`) alone without `@padai/server`. In development, `packages/web/vite.config.mjs` proxies `/api` and `/ws` to `127.0.0.1:4173`; without the backend running, API calls fail with `500 ECONNREFUSED`.

<SvgDiagram
  src="/diagrams/02-monorepo-architecture.svg"
  alt="PadAI Monorepo and WebSocket Architecture"
  caption="Monorepo boundaries across bin/padai.mjs, @padai/web (:5173/:4173), @padai/server, SQLite & Vault, Target Repo FS, and AI Providers"
  aspectRatio="960 / 560"
/>

---

## 2. Backend Architecture (`@padai/server`)

### Theory
`@padai/server` starts in `packages/server/src/index.ts`, which creates a Hono HTTP server via `createApp()` (`packages/server/src/app.ts`) and attaches two `ws` `WebSocketServer` instances using `noServer: true` on the HTTP `upgrade` event:
1. `/ws` — Multiplexed workspace event hub (`services/ws-hub.ts`) for agent statuses, streaming chat chunks, persisted messages, file changes, and git clone progress.
2. `/ws/terminal` — Interactive PTY-style shell session (`services/terminal.ts`) rooted in `workspace.rootPath`.

### Practice
Inspect the startup flow and route registration:
- Entrypoint & WebSocket upgrade: `packages/server/src/index.ts:14-61`
- Hono app, CORS, error handler, route mounts, static `PADAI_WEB_DIST` serving: `packages/server/src/app.ts:16-61`

```mermaid
sequenceDiagram
  actor User
  participant Web as "@padai/web (SPA)"
  participant API as "@padai/server (Hono)"
  participant Orch as "orchestrator.ts"
  participant DB as "SQLite (padai.db)"
  participant Hub as "wsHub (/ws)"
  participant LLM as "Vercel AI SDK / Offline Assist"

  User->>Web: Send prompt in #squad-group or @Agent
  Web->>API: POST /api/workspaces/:id/chat
  API-->>Web: 202 Accepted (async start)
  API->>Orch: runOrchestration({ workspaceId, channel, prompt })
  Orch->>DB: Save user message
  Orch->>Hub: Broadcast chat:message (user)
  loop Each agent in selectSquadSequence (up to 3)
    Orch->>Hub: Broadcast agent:status (thinking)
    Orch->>DB: Load last 12 prior channel messages
    Orch->>LLM: streamText (tools: list_files, search_code, read_file, propose_file_edit, propose_terminal_command)
    LLM-->>Orch: Text deltas + tool calls
    Orch->>Hub: Broadcast chat:chunk (delta)
    Orch->>DB: Persist final agent message + artifacts + tokenUsage
    Orch->>Hub: Broadcast chat:message (agent)
    Orch->>Hub: Broadcast agent:status (idle)
  end
```

---

## 3. Multi-Agent Orchestrator & Tools (`orchestrator.ts`)

### Theory
`packages/server/src/services/orchestrator.ts` coordinates single-agent direct channels and multi-agent `#squad-group` turns:
- **Squad Routing (`selectSquadSequence`):** Direct channels target one agent. In `#squad-group`, explicit `@Agent` mentions run only those agents; otherwise `Thalaivan` runs first, followed by keyword-matched specialists (`Kavi` for UI/React/Tailwind/theme, `Porul` for API/DB/SQLite/Docker, `Kaval` for tests/security/review/bugs), capped at 3 agents with handoff dividers (`senderType: 'handoff'`) and `priorHandoffContext` passed forward.
- **Multi-Turn Memory:** Loads the latest 15 rows for `(workspaceId, channel)` and includes up to the last 12 prior user/agent messages (truncated to 4,000 chars each) so follow-up prompts preserve context.
- **Context Injection:** Injects `repoSummary`, up to 6,000 characters of the target repo's `AGENTS.md` (if present), and attached skill `instructionsMd`.
- **5 Built-In Agent Tools (`maxSteps: 6`):**
  1. `list_files` — Returns `buildWorkspaceFileTree(rootPath, 3)` (capped at 12,000 chars).
  2. `search_code` — Calls `searchWorkspaceFiles(rootPath, query, 40)` for case-insensitive substring matches across repo files (skips `node_modules`, `.git`, `dist`, `pnpm-lock.yaml`, binaries, and files >250 KB, up to depth 5).
  3. `read_file` — Safely reads a file via `readWorkspaceFile`.
  4. `propose_file_edit` — Creates a `DiffArtifact` (`pending` in `ask` mode, or writes immediately via `writeWorkspaceFile` and marks `accepted` in `auto` mode).
  5. `propose_terminal_command` — Creates a `TerminalArtifact` (`pending`) for user approval.
- **Model Resolution & Offline Fallback:** `resolveAgentModel` checks per-workspace `agentModelOverrides`, then the agent's `defaultProvider`/`defaultModel`, then any configured BYOK vault or env fallback (`anthropic`, `google`, `openai`, `ollama`). If none exist, `runOfflineAssistTurn` inspects real files and produces deterministic `DiffArtifact` / `TerminalArtifact` cards.

### Practice
To add a new agent tool, define a `tool({ description, parameters, execute })` entry inside the `tools` object in `packages/server/src/services/orchestrator.ts:403-499`, and ensure any new artifact shape is mirrored in `packages/web/src/types/padai.ts`.

---

## 4. Security, Encryption & Workspace Sandboxing

### BYOK Vault (`services/crypto.ts` & `routes/byok.ts`)

**Theory:** API keys are encrypted before entering SQLite (`byok_keys.encrypted_secret`) using Node's `crypto` module with **AES-256-GCM**:
- A 32-byte random master key is stored at `~/.padai/.secret.key` (`0o600` file mode).
- Each secret gets a random 12-byte IV (`iv`), GCM auth tag (`tag`), and base64 ciphertext (`data`) wrapped in `{ v: 1, iv, tag, data }`.
- `GET /api/byok` never returns plaintext secrets; it masks keys with `maskSecret()` (e.g., `sk-ant••••3456`).

### Path Traversal Prevention (`services/workspace-fs.ts`)

**Theory:** Every workspace file read, write, or diff accept passes through `resolveSafeWorkspacePath(rootPath, relativePath)` (`packages/server/src/services/workspace-fs.ts:28-36`). It resolves both paths and rejects any target whose `path.relative(root, candidate)` starts with `..` or is absolute.

**Practice:**
- Always call `resolveSafeWorkspacePath` (or `readWorkspaceFile` / `writeWorkspaceFile`) when accessing workspace files.
- Never log `~/.padai/.secret.key` or decrypted credentials.

---

## 5. Database Layer (`db/index.ts`, `db/schema.ts`, `db/seed.ts`)

### Theory
PadAI uses `better-sqlite3` with Drizzle ORM (`drizzle-orm/better-sqlite3`) and enables `journal_mode = WAL` and `foreign_keys = ON`. Schema initialization happens inline via `CREATE TABLE IF NOT EXISTS` in `packages/server/src/db/index.ts:33-114`, and `ensureSeedData()` (`packages/server/src/db/seed.ts:434-491`) idempotently inserts **6 skills**, **4 agents**, and **9 prompts** using `.onConflictDoNothing()`.

### Practice
When adding or altering columns, update **both**:
1. Drizzle definitions in `packages/server/src/db/schema.ts`
2. Inline DDL in `packages/server/src/db/index.ts`

> [!WARNING]
> **[Needs Verification]:** PadAI currently uses `CREATE TABLE IF NOT EXISTS` without an automated migration runner (`drizzle-kit migrate`). Existing local `~/.padai/padai.db` files will not automatically gain newly added columns unless migrated manually or recreated.

---

## 6. Frontend Architecture (`@padai/web`)

### Theory
`@padai/web` is a React 19 SPA using:
- **Routing (`App.tsx`):** `/workspace`, `/workspace/:id/setup`, `/workspace/:id/byok`, `/workspace/:id`, `/agents`, `/skills`, `/prompts`, `/keys`, and `/docs` (`/docs/:lang/:slug`).
- **Server State (`@tanstack/react-query` + `lib/api.ts`):** Queries and mutations talk to `/api/*` and invalidate caches upon WebSocket events or artifact actions.
- **UI State (`store/useAppStore.ts`):** Zustand store persisting theme (`dark`, `light`, `abyss`, `paper` via `data-theme` attribute and `localStorage`), sidebar collapse toggles, compact composer mode, modal visibility (`QuickSwitcherModal` `⌘K`, `SettingsModal` `⌘,`), and live `agentStatuses`.
- **Execution Components:** `DiffCard.tsx` (`diff` library for Unified/Split views), `TerminalCard.tsx`, `WebTerminal.tsx` (`@xterm/xterm` + `@xterm/addon-fit`), and `InspectorPanel.tsx`.

### Practice
Run frontend typechecking after editing any `.ts` or `.tsx` files:

```powershell
pnpm --filter @padai/web typecheck
```

---

## 7. Known Architectural Gaps (`[Needs Verification]`)

1. **Terminal Window Resize No-Op:** `packages/server/src/services/terminal.ts:48-50` ignores `{ type: 'resize' }` messages because it uses `child_process.spawn` rather than `node-pty`.
2. **Unused MCP Dependency:** `@modelcontextprotocol/sdk` (`^1.8.0`) is declared in `packages/server/package.json`, but no MCP client/server integration is wired in `packages/server/src/` yet.
3. **CI/CD & Containerization:** No `.github/workflows/` pipeline or `Dockerfile` / `docker-compose.yml` exists in the repository yet.
