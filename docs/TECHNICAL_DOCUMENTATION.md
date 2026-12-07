# PadAI (படை) — Technical Documentation

> **Ground Truth Notice:** This document is derived strictly from the source code, configuration files, and package manifests in `f:\Projects\padai`. Where expected production artifacts or integrations are absent from the repository, they are explicitly marked `[Needs Verification / Missing Info]`.

---

## 1. Executive Summary & Project Overview

### What PadAI Does
**PadAI** (*from the Tamil word "படை", meaning Squad / Task Force*) is a **local-first, Bring-Your-Own-Key (BYOK) multi-agent engineering workspace** packaged as a `pnpm` TypeScript monorepo (`@padai/server`, `@padai/web`, and root CLI `bin/padai.mjs`). It runs locally on the developer's machine, persists all configuration and conversation state in an embedded SQLite database (`~/.padai/padai.db`), encrypts LLM credentials locally with AES-256-GCM, scans local or cloned Git repositories, and orchestrates specialized AI agents (`Thalaivan`, `Kavi`, `Porul`, `Kaval`, plus user-created agents) with human-in-the-loop code diff and terminal approval gates.

### Problem Solved & Primary Use Cases
- **Local-First AI Engineering Without Vendor Lock-In:** Engineers bring keys for Anthropic Claude, Google Gemini, OpenAI, or local Ollama models—or operate offline without keys using `runOfflineAssistTurn`.
- **Structured Multi-Agent Collaboration:** Supports both `# squad-group` multi-agent handoffs and 1-on-1 `@Agent` channels anchored in a live repository tree (`chokidar` + `simple-git`).
- **Controlled File & Shell Execution:** In default `ask` safety mode, agent code edits render as interactive Unified/Split `DiffCard` proposals (`Accept`/`Reject`), and proposed shell commands render as `TerminalCard` gates (`Run`/`Skip`).
- **Reusable Engineering Catalogs:** Full CRUD management for **Agents** (`/agents`), **Skills** (`/skills`), and **Prompt Templates** (`/prompts`) stored in SQLite.

### Current Project Maturity
- **Maturity Tier:** **Functional v1.0.0 Local-First MVP / Single-User Workstation App**.
- **Verified Capabilities:**
  - Backend TypeScript compilation (`tsc`), frontend TypeScript + Vite production bundle (`1,688` modules), and `7/7` backend integration tests passing in [server.test.ts](file:///f:/Projects/padai/packages/server/src/__tests__/server.test.ts).
  - Live HTTP `200` verified across all REST endpoints and Vite dev proxy (`http://127.0.0.1:4173` & `http://localhost:5174`).
- **Known Maturity Gaps:**
  - `[Needs Verification / Missing Info]` No frontend unit/E2E tests (`packages/web` has `vitest` in `devDependencies` but zero test files).
  - `[Needs Verification / Missing Info]` No CI/CD pipeline (`.github/workflows`), `Dockerfile`, or automated Drizzle migration history (`drizzle.config.*`).
  - `[Needs Verification / Missing Info]` `@modelcontextprotocol/sdk` (`^1.8.0`) is listed in [packages/server/package.json](file:///f:/Projects/padai/packages/server/package.json) but is not yet imported or wired into [orchestrator.ts](file:///f:/Projects/padai/packages/server/src/services/orchestrator.ts).

---

## 2. Tech Stack & Dependencies

### Core Runtime & Tooling
- **Runtime:** Node.js `v22+` (verified on `v22.21.1`)
- **Language:** TypeScript `^5.8.2` (`strict: true`, `ES2022` target, `NodeNext` on server, `Bundler` on web)
- **Package Manager:** `pnpm` (`v9.15.9`) workspace monorepo (`packages/*`)
- **License:** MIT ([package.json](file:///f:/Projects/padai/package.json))

### Key Backend Dependencies (`@padai/server`)

| Package | Version Range | Role in Project |
| :--- | :--- | :--- |
| `hono` | `^4.7.5` | Lightweight HTTP router, CORS middleware, static file serving, error handler |
| `@hono/node-server` | `^1.13.8` | Node HTTP server adapter (`serve`) & static asset middleware (`serveStatic`) |
| `ws` | `^8.18.1` | WebSocket server for `/ws` (chat chunks, fs changes, clone progress) and `/ws/terminal` |
| `better-sqlite3` | `^11.8.1` | Synchronous embedded SQLite driver (`WAL` mode) |
| `drizzle-orm` | `^0.41.0` | Type-safe SQLite query builder & schema definition |
| `zod` | `^3.24.2` | Request payload validation and AI SDK tool parameter schemas |
| `ai` | `^4.3.19` | Vercel AI SDK (`streamText`, `generateText`, `tool`) |
| `@ai-sdk/anthropic` | `^1.2.12` | Anthropic Claude provider adapter |
| `@ai-sdk/google` | `^1.2.22` | Google Gemini provider adapter |
| `@ai-sdk/openai` | `^1.3.24` | OpenAI provider adapter |
| `ollama-ai-provider` | `^1.2.0` | Local Ollama LLM provider adapter (LanguageModelV1 compatible with `ai` v4) |
| `simple-git` | `^3.27.0` | `git clone --progress` and repository `git status` inspection |
| `chokidar` | `^4.0.3` | Live filesystem watcher broadcasting `fs:changed` events |
| `@modelcontextprotocol/sdk` | `^1.8.0` | `[Needs Verification / Missing Info]` Installed in `package.json`; not yet imported in `src/` |

### Key Frontend Dependencies (`@padai/web`)

| Package | Version Range | Role in Project |
| :--- | :--- | :--- |
| `react` / `react-dom` | `^19.0.0` | UI rendering library |
| `react-router-dom` | `^7.4.0` | Client-side routing (`/workspace`, `/agents`, `/skills`, `/prompts`, `/keys`) |
| `@tanstack/react-query` | `^5.69.0` | Server-state fetching, caching, mutations, and query invalidation |
| `zustand` | `^5.0.3` | Client-side UI state (theme, collapsed sidebar, quick switcher, live agent statuses) |
| `tailwindcss` / `@tailwindcss/vite` | `^4.0.14` | CSS-first Tailwind v4 theming (`@theme` tokens for Dark Obsidian & Light Parchment) |
| `lucide-react` | `^0.483.0` | Vector icon system |
| `diff` | `^7.0.0` | Line-level diff computation (`diffLines`) for Unified & Split `DiffCard` |
| `@xterm/xterm` & `@xterm/addon-fit` | `^5.5.0` / `^0.10.0` | Embedded interactive terminal connected to `/ws/terminal` |
| `clsx` / `tailwind-merge` / `class-variance-authority` | `^2.1.1` / `^3.0.2` / `^0.7.1` | Conditional class merging (`cn()` in [utils.ts](file:///f:/Projects/padai/packages/web/src/lib/utils.ts)) |

### External Services & Local Storage
- **Database:** Local SQLite file (`~/.padai/padai.db`, WAL mode). No external database server or Redis cache is used.
- **External APIs (Optional BYOK):** Anthropic API, Google Generative AI API, OpenAI API, or local Ollama HTTP server (`http://localhost:11434`).
- **Fonts:** Google Fonts (`Inter`, `Space Grotesk`, `JetBrains Mono`) loaded via stylesheet link in [index.html](file:///f:/Projects/padai/packages/web/index.html).

---

## 3. System Architecture & Data Flow

### Architectural Pattern
PadAI follows a **Local-First Modular Monolith inside a `pnpm` Monorepo**:
- **Single-process production serving:** [bin/padai.mjs](file:///f:/Projects/padai/bin/padai.mjs) invokes `startServer(port)` in `@padai/server`, which serves REST APIs (`/api/*`), WebSocket upgrades (`/ws`, `/ws/terminal`), and the static Vite SPA (`packages/web/dist`) on a single HTTP server (`0.0.0.0:4173`).
- **Dual-process development:** `pnpm dev` runs `tsx watch src/index.ts` (`127.0.0.1:4173`) alongside `vite --port 5173`, with Vite proxying `/api` and `/ws` to `127.0.0.1:4173`.

### System Architecture Diagram

```mermaid
graph TD
  Browser["Browser (React 19 + TanStack Query + Zustand)"]
  Vite["Vite Dev Proxy (:5173) [Dev Only]"]
  CLI["CLI Entry (bin/padai.mjs start / seed)"]
  Hono["Hono HTTP Server (:4173)"]
  WSS["WebSocket Upgrade Handler (/ws & /ws/terminal)"]
  Routes["REST Routers (/api/skills, agents, prompts, byok, workspaces)"]
  Orch["Orchestrator (orchestrator.ts)"]
  Scanner["Repo Scanner (scanner.ts)"]
  FS["Workspace FS + Chokidar + simple-git"]
  Term["Shell PTY Bridge (terminal.ts)"]
  Crypto["AES-256-GCM Vault (crypto.ts)"]
  DB[("SQLite ~/.padai/padai.db")]
  Keys[("Master Key ~/.padai/.secret.key")]
  LLMs["External / Local LLMs (Claude, Gemini, OpenAI, Ollama)"]

  CLI --> Hono
  Browser --> Vite
  Vite --> Hono
  Browser --> Hono
  Browser --> WSS
  Hono --> Routes
  Routes --> DB
  Routes --> Scanner
  Routes --> FS
  Routes --> Crypto
  Crypto --> Keys
  Routes --> Orch
  Orch --> DB
  Orch --> FS
  Orch --> LLMs
  Orch --> WSS
  FS --> WSS
  WSS --> Term
```

### End-to-End Request Flow (`# squad-group` Chat Turn)

```mermaid
sequenceDiagram
  participant U as User (WorkspaceCommandCenter)
  participant API as Hono POST /api/workspaces/:id/chat
  participant O as orchestrator.ts
  participant AI as AI SDK / Offline Assist
  participant DB as SQLite (messages)
  participant WS as wsHub (/ws)

  U->>API: POST { channel: "squad-group", prompt }
  API-->>U: 202 Accepted (async background execution)
  API->>O: runOrchestration()
  O->>DB: Persist user message
  O->>WS: Broadcast chat:message (user)
  loop For each selected squad agent (1..3)
    O->>WS: Broadcast agent:status ("thinking")
    O->>AI: streamText(...) with read_file, list_files, propose_file_edit, propose_terminal_command
    AI-->>WS: Stream chat:chunk deltas
    AI-->>O: Emit DiffArtifact / TerminalArtifact
    O->>DB: Persist agent message + artifacts + tokenUsage
    O->>WS: Broadcast chat:message & agent:status ("idle")
  end
  WS-->>U: Live UI update + DiffCard / TerminalCard rendered
```

### Security Model
- **Credential Protection ([crypto.ts](file:///f:/Projects/padai/packages/server/src/services/crypto.ts)):** BYOK secrets are encrypted with **AES-256-GCM** using a 12-byte random IV and 32-byte master key persisted at `~/.padai/.secret.key` (`0o600` file mode on POSIX). `GET /api/byok` returns only masked prefixes/suffixes (`maskSecret`).
- **Filesystem Sandboxing ([workspace-fs.ts](file:///f:/Projects/padai/packages/server/src/services/workspace-fs.ts)):** `resolveSafeWorkspacePath(rootPath, relativePath)` rejects `..` traversal or absolute escapes outside the workspace root.
- **Human-in-the-Loop Execution:** Default workspace `safetyMode` is `'ask'`, staging agent file edits as pending `DiffCard` proposals instead of writing directly to disk, and staging shell commands as pending `TerminalCard` approvals.
- **Authentication & Network Exposure (`[Needs Verification / Missing Info]`):** There is no user login, session token, or RBAC middleware, and `app.use('/api/*', cors())` allows cross-origin requests. PadAI is strictly intended for single-user `localhost` operation in its current state.

---

## 4. Directory & File Structure

```text
padai/
├── bin/
│   └── padai.mjs                        # Production CLI (`padai start [--port]`, `padai seed`)
├── cli-banner.ts                        # Standalone banner helper (also inlined in bin/padai.mjs)
├── logo.svg                             # PadAI Tamil "ப" SVG brand mark
├── package.json                         # Root workspace scripts & pnpm build allowlist
├── pnpm-workspace.yaml                  # Workspace glob (`packages/*`)
├── tsconfig.base.json                   # Shared strict TypeScript compiler options
├── README.md                            # Quick-start guide
├── docs/
│   └── TECHNICAL_DOCUMENTATION.md       # This full architectural reference
└── packages/
    ├── server/
    │   ├── package.json                 # `@padai/server` manifest & scripts
    │   ├── tsconfig.json                # NodeNext TypeScript build config
    │   └── src/
    │       ├── index.ts                 # HTTP/WS server bootstrap (`startServer`)
    │       ├── app.ts                   # Hono app, CORS, error handler, route mounting, static SPA
    │       ├── db/
    │       │   ├── index.ts             # better-sqlite3 init, WAL mode, inline DDL
    │       │   ├── schema.ts            # Drizzle tables (`skills`, `agents`, `prompts`, `byok_keys`, `workspaces`, `messages`)
    │       │   └── seed.ts              # Idempotent seed for 6 skills, 4 agents, 6 prompts
    │       ├── routes/
    │       │   ├── skills.ts            # `/api/skills` CRUD
    │       │   ├── agents.ts            # `/api/agents` CRUD + duplicate
    │       │   ├── prompts.ts           # `/api/prompts` CRUD + duplicate
    │       │   ├── byok.ts              # `/api/byok` list, verify/save, Ollama discovery, delete
    │       │   └── workspaces.ts        # `/api/workspaces` init, browse-dirs, scan, squad, files, chat, artifacts
    │       ├── services/
    │       │   ├── ai-providers.ts      # Vercel AI SDK model factory & credential verification
    │       │   ├── crypto.ts            # AES-256-GCM encryption/decryption & masking
    │       │   ├── orchestrator.ts      # Multi-agent routing, AI SDK tool loop, Offline Assist fallback
    │       │   ├── scanner.ts           # Deterministic repository stack & squad recommender
    │       │   ├── terminal.ts          # Child-process shell bridge over `/ws/terminal`
    │       │   ├── workspace-fs.ts      # Safe path resolution, file tree, git status, chokidar watchers
    │       │   └── ws-hub.ts            # Workspace-scoped WebSocket broadcast hub
    │       └── __tests__/
    │           └── server.test.ts       # Vitest integration suite (7 tests)
    └── web/
        ├── package.json                 # `@padai/web` manifest
        ├── tsconfig.json                # DOM/React TypeScript config
        ├── vite.config.mjs              # Vite 7 config + `/api` & `/ws` proxy to `127.0.0.1:4173`
        ├── index.html                   # HTML shell & Google Fonts links
        ├── public/favicon.svg           # PadAI favicon
        └── src/
            ├── main.tsx                 # React 19 root mount
            ├── App.tsx                  # QueryClient, ToastProvider, BrowserRouter routes
            ├── index.css                # Tailwind v4 `@theme` tokens, `:focus-visible`, reduced-motion
            ├── types/padai.ts           # Frontend TypeScript domain interfaces
            ├── lib/
            │   ├── api.ts               # Typed `fetch` wrapper for all `/api/*` endpoints
            │   └── utils.ts             # `cn()` class utility
            ├── store/useAppStore.ts     # Zustand store (theme, sidebarCollapsed, quickSwitcherOpen, agentStatuses)
            ├── components/
            │   ├── AppShell.tsx         # Collapsible sidebar, Agent Roster, top bar, 5-tab mobile nav
            │   ├── BrandLogo.tsx        # SVG mark + Space Grotesk wordmark
            │   ├── DiffCard.tsx         # Unified & Split diff viewer (`diffLines`) + Accept/Reject
            │   ├── TerminalCard.tsx     # Permission-style command gate + Run/Skip + output
            │   ├── WebTerminal.tsx      # Embedded `@xterm/xterm` terminal component
            │   ├── QuickSwitcherModal.tsx # `Cmd/Ctrl + K` command palette
            │   ├── ui/                  # `Modal.tsx`, `ConfirmDialog.tsx`, `Toast.tsx`, `QueryStates.tsx`
            │   └── workspace/           # `FileTreePanel.tsx`, `InspectorPanel.tsx`
            └── pages/
                ├── WorkspaceInitPage.tsx      # Stage 1: Local folder + Windows drive browser & Git clone
                ├── WorkspaceSetupPage.tsx     # Stage 2: Scan badges, agent/skill toggles, custom agent drawer
                ├── ByokPage.tsx               # Stage 3 / `/keys`: 4 BYOK cards & per-agent overrides
                ├── WorkspaceCommandCenter.tsx # Stage 4: 3-pane Command Center
                ├── AgentsPage.tsx             # `/agents` CRUD
                ├── SkillsPage.tsx             # `/skills` CRUD (table + Markdown preview)
                └── PromptsPage.tsx            # `/prompts` CRUD
```

---

## 5. Developer Setup & Local Environment

### Prerequisites
- **OS:** Windows, macOS, or Linux (verified on Windows 11 with PowerShell 5.1)
- **Node.js:** `>= 22.0.0`
- **pnpm:** `9.x` (`npm install -g pnpm@9`)
- **Git:** Required for `simple-git` cloning and status detection
- **C++ Build Tools (Conditional):** `better-sqlite3` downloads prebuilt binaries during `pnpm install`; native build tools are only needed if prebuilt binaries are unavailable for your platform.

### Commands

```powershell
# 1. Install workspace dependencies
pnpm install

# 2. Typecheck both packages
pnpm typecheck

# 3. Build web SPA + server JS
pnpm build

# 4. Run production CLI server (http://localhost:4173)
pnpm start
# or custom port:
node bin/padai.mjs start --port 4173

# 5. Run dev servers with hot reload (Server :4173 + Vite :5173)
pnpm dev

# 6. Seed SQLite explicitly
pnpm db:seed
```

### Environment Variables
> `[Needs Verification / Missing Info]` No `.env.example` file exists in the repository; all variables below were extracted from `process.env.*` references in code.

| Variable | Required | Default | Purpose | Example |
| :--- | :--- | :--- | :--- | :--- |
| `PORT` | Optional | `4173` | HTTP & WebSocket server port | `4173` |
| `NODE_ENV` | Optional | *(unset)* | Enables static `web/dist` serving in `app.ts` when `'production'` | `production` |
| `PADAI_HOME` | Optional | `~/.padai` | Base directory for SQLite DB & `.secret.key` | `C:\Users\dev\.padai` |
| `PADAI_DB_PATH` | Optional | `~/.padai/padai.db` | Explicit override for SQLite database path | `/tmp/padai-test.db` |
| `PADAI_WEB_DIST` | Optional | `packages/web/dist` | Explicit path to built frontend assets | `F:\Projects\padai\packages\web\dist` |
| `ANTHROPIC_API_KEY` | Optional | *(unset)* | Env fallback if Anthropic key is not stored in Vault | `sk-ant-...` |
| `GOOGLE_GENERATIVE_AI_API_KEY` | Optional | *(unset)* | Env fallback for Google Gemini | `AIza...` |
| `GEMINI_API_KEY` | Optional | *(unset)* | Secondary env fallback for Google Gemini | `AIza...` |
| `OPENAI_API_KEY` | Optional | *(unset)* | Env fallback for OpenAI | `sk-...` |
| `SHELL` | Optional | `/bin/sh` | POSIX shell used by `terminal.ts` (Windows uses `powershell.exe`) | `/bin/zsh` |

---

## 6. Core Modules & Business Logic

### 1. Deterministic Repository Scanner ([scanner.ts](file:///f:/Projects/padai/packages/server/src/services/scanner.ts))
- Walks up to depth `3` (`maxFiles = 600`), skipping `node_modules`, `.git`, `dist`, `build`, `.next`, `.venv`, `venv`, `__pycache__`, `target`, `.turbo`.
- Inspects `package.json`, `tsconfig.json`, `pyproject.toml`, `requirements.txt`, `go.mod`, `Cargo.toml`, `prisma/schema.prisma`, `Dockerfile`, `docker-compose.y*ml`, and `.github/workflows/*.y*ml`.
- Maps detected signals to `recommendedAgentIds` (`agent-thalaivan` + `agent-kaval` always; `agent-kavi` on frontend files/deps; `agent-porul` on backend/infra) and `recommendedSkillIds`.

### 2. Multi-Agent Orchestrator ([orchestrator.ts](file:///f:/Projects/padai/packages/server/src/services/orchestrator.ts))
- **`selectSquadSequence`:**
  - Direct channel (`channel !== 'squad-group'`): routes exclusively to the targeted agent.
  - `# squad-group`: honors explicit `@Agent` mentions first; otherwise selects `Thalaivan` plus keyword-matched specialists (`Kavi` for UI/CSS/React, `Porul` for API/DB/Docker, `Kaval` for tests/security/bugs), capped at 3 agents per prompt.
- **Tool Loop (`runSingleAgentTurn`):** Uses `streamText` (`maxSteps: 6`) with 4 tools: `list_files`, `read_file`, `propose_file_edit` (generates `DiffArtifact`), and `propose_terminal_command` (generates `TerminalArtifact`).
- **Offline Fallback (`runOfflineAssistTurn`):** Automatically triggers when `getCredentialForProvider(provider)` returns `null`, inspecting the real file tree and emitting deterministic responses + sample artifacts (`provider: 'offline'`, `model: 'local-workspace-assist'`).

### 3. Frontend State & Primitives (`packages/web/src/`)
- **Server State:** `@tanstack/react-query` (`retry: 1`, `refetchOnWindowFocus: false`) manages all CRUD & workspace resources and invalidates queries on mutation or incoming WebSocket `chat:message` / `fs:changed` events.
- **UI State:** `useAppStore` (Zustand) persists `theme` (`dark` default / `light`) and `sidebarCollapsed` in `localStorage`, and holds transient `quickSwitcherOpen` and `agentStatuses`.
- **Shared Accessibility Primitives:** `Modal` (focus trap, `Escape`, focus return), `ConfirmDialog`, `ToastProvider` (`aria-live="polite"`), and `QueryErrorState` / `EmptyState`.

---

## 7. API Reference & Public Interfaces

All endpoints are served unauthenticated on `http://localhost:4173` (CORS enabled on `/api/*`). Invalid JSON bodies validated by Zod return HTTP `400` with `{ error }`; unhandled exceptions return HTTP `500` `{ error: string }`.

### Health & CRUD Endpoints

| Resource | Method & Path | Request / Query | Response (`200` / `201`) |
| :--- | :--- | :--- | :--- |
| Health | `GET /api/health` | — | `{ ok: true, name: "PadAI", version: "1.0.0", timestamp }` |
| Skills | `GET /api/skills` | `?q=` | `{ skills: Skill[] }` |
| Skills | `POST /api/skills` | `{ name, slug?, description, triggerPatterns?, allowedTools?, instructionsMd }` | `201 { skill }` |
| Skills | `PUT /api/skills/:id` | Partial skill payload | `{ skill }` (or `404`) |
| Skills | `DELETE /api/skills/:id` | — | `{ ok: true }` (or `404`) |
| Agents | `GET /api/agents` | `?q=` | `{ agents: Agent[] }` |
| Agents | `POST /api/agents` | `{ name, roleTitle, avatarColor?, systemPrompt, defaultProvider?, defaultModel?, skillIds? }` | `201 { agent }` |
| Agents | `POST /api/agents/:id/duplicate` | — | `201 { agent }` |
| Agents | `PUT /api/agents/:id` | Partial agent payload | `{ agent }` |
| Agents | `DELETE /api/agents/:id` | — | `{ ok: true }` |
| Prompts | `GET /api/prompts` | `?q=&category=` | `{ prompts: PromptTemplate[] }` |
| Prompts | `POST /api/prompts` | `{ title, slug?, category?, description, content, tags? }` | `201 { prompt }` |
| Prompts | `POST /api/prompts/:id/duplicate` | — | `201 { prompt }` |
| Prompts | `PUT /api/prompts/:id` | Partial prompt payload | `{ prompt }` |
| Prompts | `DELETE /api/prompts/:id` | — | `{ ok: true }` |

### BYOK Endpoints (`/api/byok`)
- `GET /api/byok` → `{ providers: ByokProviderInfo[], anyReady: boolean }` (never returns plaintext keys; returns `maskedKey`).
- `GET /api/byok/ollama/models?baseUrl=http://localhost:11434` → `{ ok, models: string[], error? }`.
- `POST /api/byok/verify` → `{ provider, apiKey?, baseUrl?, defaultModel, skipRemoteCheck? }` → encrypts & upserts key (`200 { ok: true, provider, verified, models? }`, or `400` if remote check fails).
- `DELETE /api/byok/:provider` → `{ ok: true }`.

### Workspace, Chat & Artifact Endpoints (`/api/workspaces`)
- `GET /api/workspaces` → `{ workspaces: Workspace[] }` (ordered by `lastOpenedAt DESC`).
- `GET /api/workspaces/browse-dirs?path=...` → `{ currentPath, parentPath, drives: string[], directories }`.
- `POST /api/workspaces/init` → `{ mode: "local", localPath }` **or** `{ mode: "clone", gitUrl, parentDir, folderName?, cloneId? }` → `{ workspace, scan }`.
- `GET /api/workspaces/:id` → `{ workspace, scan }`.
- `POST /api/workspaces/:id/rescan` → `{ workspace, scan }`.
- `PUT /api/workspaces/:id/squad` → `{ squadAgentIds?, squadSkillIds?, agentModelOverrides?, safetyMode?, stage? }` → `{ workspace }`.
- `GET /api/workspaces/:id/files` → `{ tree: FileTreeNode[] }`.
- `GET /api/workspaces/:id/file?path=...` → `{ path, content }` (rejects path traversal with `400`).
- `GET /api/workspaces/:id/messages?channel=...` → `{ messages: ChatMessage[] }`.
- `POST /api/workspaces/:id/chat` → `{ channel, prompt }` → `202 { ok: true, accepted: true }`.
- `POST /api/workspaces/:id/artifacts/diff` → `{ messageId, artifactId, action: "accept" | "reject" }` → `{ ok: true, artifact }`.
- `POST /api/workspaces/:id/artifacts/terminal` → `{ messageId, artifactId, action: "run" | "skip" }` → `{ ok: true, artifact }` (30s `exec` timeout).
- `DELETE /api/workspaces/:id` → deletes workspace + its messages (`{ ok: true }`).

### WebSocket Interfaces
- **`ws://localhost:4173/ws?workspaceId=<id>`:** Server broadcasts `agent:status`, `chat:chunk`, `chat:message`, `chat:handoff`, `fs:changed`, `clone:progress`, and `clone:error`.
- **`ws://localhost:4173/ws/terminal?workspaceId=<id>`:** Interactive shell stream rooted at `workspace.rootPath`. Accepts `{ type: "input", data }` JSON frames or raw text.

### CLI Interface ([bin/padai.mjs](file:///f:/Projects/padai/bin/padai.mjs))
```powershell
node bin/padai.mjs start [--port 4173]   # Starts HTTP/WS server + prints banner
node bin/padai.mjs seed                  # Seeds SQLite DB and exits
node bin/padai.mjs --help                # Prints usage
```

---

## 8. Database Schema & Data Models

Database engine: SQLite (`better-sqlite3`, `WAL` mode, `foreign_keys = ON`) defined in [schema.ts](file:///f:/Projects/padai/packages/server/src/db/schema.ts) and initialized via `CREATE TABLE IF NOT EXISTS` in [db/index.ts](file:///f:/Projects/padai/packages/server/src/db/index.ts).

```mermaid
erDiagram
  SKILLS {
    text id PK
    text name
    text slug UK
    text description
    text trigger_patterns
    text allowed_tools
    text instructions_md
    integer is_builtin
    integer created_at
    integer updated_at
  }
  AGENTS {
    text id PK
    text name
    text role_title
    text avatar_color
    text system_prompt
    text default_provider
    text default_model
    text skill_ids
    integer is_builtin
    integer created_at
    integer updated_at
  }
  PROMPTS {
    text id PK
    text title
    text slug UK
    text category
    text description
    text content
    text tags
    integer is_builtin
    integer created_at
    integer updated_at
  }
  BYOK_KEYS {
    text id PK
    text provider UK
    text encrypted_secret
    text base_url
    text default_model
    integer verified
    integer updated_at
  }
  WORKSPACES {
    text id PK
    text name
    text root_path UK
    text git_remote
    text tech_stack
    text squad_agent_ids
    text squad_skill_ids
    text agent_model_overrides
    text safety_mode
    integer stage
    integer last_opened_at
    integer created_at
  }
  MESSAGES {
    text id PK
    text workspace_id
    text channel
    text sender_type
    text agent_id
    text agent_name
    text agent_color
    text content
    text artifacts
    text token_usage
    integer created_at
  }
  WORKSPACES ||--o{ MESSAGES : "workspace_id (logical ref)"
  AGENTS ||--o{ MESSAGES : "agent_id (logical ref)"
```

- **Indexes:** `idx_messages_ws_channel ON messages(workspace_id, channel, created_at)`.
- **Note on Referential Integrity:** `messages.workspace_id`, `messages.agent_id`, `agents.skill_ids`, `workspaces.squad_agent_ids`, and `workspaces.squad_skill_ids` are stored as logical references / JSON arrays without SQL `FOREIGN KEY` constraints (`[Needs Verification / Missing Info]`). Deleting a workspace explicitly deletes its messages in `routes/workspaces.ts`, whereas deleting an agent or skill leaves stale IDs in `squad_agent_ids` / `skill_ids` (filtered safely at read time).

---

## 9. Testing, CI/CD & Deployment

### Automated Tests
- **Backend Integration Suite (`@padai/server`):**
  - Run via `pnpm --filter @padai/server test` (`vitest run`).
  - Uses an isolated temporary `PADAI_HOME` & `PADAI_DB_PATH` per run (`server.test.ts` — 7 tests covering AES-256-GCM BYOK vault, Skills CRUD, Agents CRUD + duplicate, Prompts CRUD + duplicate, `browse-dirs` fallback/drives, local workspace init + offline orchestration + Diff accept + Terminal skip, and offline local Git clone).
- **Frontend Tests (`@padai/web`):**
  - `[Needs Verification / Missing Info]` No unit, component, or Playwright E2E test files exist under `packages/web/src/`. Running `pnpm test` at root fails on `@padai/web` unless test files are added or `--passWithNoTests` is configured.

### CI/CD & Deployment
- `[Needs Verification / Missing Info]` No GitHub Actions workflows (`.github/workflows`), `Dockerfile`, or cloud deployment manifests exist in the repository. PadAI is currently packaged strictly for local `node bin/padai.mjs start` / `pnpm start` execution.

---

## 10. Troubleshooting & Common Pitfalls

1. **Vite Proxy `500 ECONNREFUSED` on `/api/*`:** Occurs when `vite` (`:5173`) runs without `@padai/server` (`:4173`). Always start both via `pnpm dev` from the root, or use single-process `pnpm start`.
2. **Windows `tsx` / `vite.config.mjs` ESM Resolution:**
   - `vite.config.mjs` is intentionally `.mjs` (not `.ts`) because Vite's `.vite-temp` bundling fails to resolve `vite` inside `pnpm`'s isolated `node_modules` layout on Windows.
   - `packages/server/src/index.ts` and `db/seed.ts` normalize `process.argv[1]` with `path.resolve(...).toLowerCase()` so `tsx watch src/index.ts` reliably triggers startup on Windows.
3. **`better-sqlite3` `EBUSY` on Windows File Cleanup:** Open SQLite handles lock the `.db` file on Windows; tests and CLI scripts must call `sqlite.close()` and `workspaceWatchers.closeAll()` before deleting temporary DB directories.
4. **Windows `Start-Process` / `pnpm` Invocation:** On Windows, `pnpm` is a `.cmd` shim; spawning background processes requires `cmd.exe /c pnpm ...` or calling `node` directly.
5. **Interactive Terminal (`terminal.ts`) Limitations:** Uses Node `child_process.spawn` pipes rather than a native `node-pty` pseudo-terminal, so full-screen TUIs (e.g., `vim`, `htop`) are not supported; standard CLI commands work normally.

---

## 11. Technical Audit & Recommendations

### Strengths
- **Clean Monorepo Separation:** Strict TypeScript across both packages, shared `tsconfig.base.json`, Zod schema validation on every mutating endpoint, and isolated temporary DB testing in Vitest.
- **Safe Local-First Architecture:** AES-256-GCM encrypted key vault with masked API responses, strict `resolveSafeWorkspacePath` traversal guards, and non-destructive `ask` safety mode by default.
- **Zero-Key Operability:** Offline Workspace Assist + deterministic `scanner.ts` let engineers inspect repos, preview diffs, and run commands without needing external API keys.

### Risks & Technical Debt
1. **Unwired Dependency (`@modelcontextprotocol/sdk`):** Declared in `@padai/server/package.json` (`^1.8.0`) but unused; creates misleading surface area until MCP server configuration/tool bridging is implemented.
2. **Missing Frontend Tests & CI:** Zero Vitest/Testing Library specs in `@padai/web`, and `pnpm test` at root fails on `@padai/web` (`no test files found`).
3. **Bundle Size Warning:** Vite emits a single `775.74 kB` (`210.59 kB` gzip) JS chunk because `@xterm/xterm` and pages are not lazy-loaded (`React.lazy` / dynamic `import()`).
4. **Duplicate Banner Source:** Root `cli-banner.ts` is unused by `bin/padai.mjs`, which maintains an inline copy of `printPadaiBanner`.
5. **Unauthenticated Open CORS & Shell Execution:** `cors()` allows all origins and `artifacts/terminal` executes arbitrary commands via `exec`; safe only while bound strictly to single-user localhost use.

### Prioritized Roadmap

| Priority | Action | Impact |
| :--- | :--- | :--- |
| **P0** | Configure `@padai/web` Vitest (`--passWithNoTests` or add component tests for `DiffCard`, `AppShell`, CRUD modals) so root `pnpm test` passes cleanly | Prevents broken root test script & regressions |
| **P0** | Lock `cors()` origin to `http://localhost:*` / `http://127.0.0.1:*` in `app.ts` | Hardens local server against cross-site browser requests |
| **P1** | Code-split `WorkspaceCommandCenter` & `WebTerminal` (`React.lazy`) to drop initial Vite JS bundle below `500 kB` | Faster initial load |
| **P1** | Wire `@modelcontextprotocol/sdk` into `orchestrator.ts` (or remove unused dependency) | Aligns dependencies with implemented capabilities |
| **P2** | Add `.env.example`, GitHub Actions CI (`typecheck`, `build`, `test`), and Drizzle SQL migrations (`drizzle.config.ts`) | Production CI & schema evolution hygiene |
