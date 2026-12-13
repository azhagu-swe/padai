> [English](../en/02-DEVELOPER-GUIDE.md) | **Tanglish** | [தமிழ்](../ta/02-DEVELOPER-GUIDE.md) · [← Previous: User Guide](./01-USER-GUIDE.md) | [Next: API & Data Reference →](./03-API-AND-DATA-REFERENCE.md)

# PadAI (படை) — Developer Guide (Tanglish)

Indha Developer Guide-la PadAI codebase-oda internal architecture, monorepo boundaries, server orchestration flow, frontend state/theme system, and local dev workflow epdi work aagudhu-nu detail-aa paakalam. Pudhusa feature build panra munadi idha oru thadava padichittingana, romba fast-aa safe-aa ship pannalam.

---

## Table of Contents

1. [Monorepo Topology & Boundaries](#1-monorepo-topology--boundaries)
2. [End-to-End Architecture Flow](#2-end-to-end-architecture-flow)
3. [Backend Deep Dive (`@padai/server`)](#3-backend-deep-dive-padaiserver)
4. [Frontend Deep Dive (`@padai/web`)](#4-frontend-deep-dive-padaiweb)
5. [Security & Filesystem Guardrails](#5-security--filesystem-guardrails)
6. [Testing & Verification Scripts](#6-testing--verification-scripts)

---

## 1. Monorepo Topology & Boundaries

### Theory: Package Isolation Epdi Enforce Aagudhu?

PadAI oru strict ESM TypeScript `pnpm` workspace monorepo. Moonu main parts irukku:

| Path | Package / Entry | Stack | Responsibility |
| :--- | :--- | :--- | :--- |
| `bin/padai.mjs` | `padai` CLI | Node 22+ ESM | Prod server (`PADAI_WEB_DIST`) launch & `seed` command |
| `packages/server` | `@padai/server` | Hono, `ws`, Drizzle, `better-sqlite3`, Vercel AI SDK `ai` | REST + WS APIs, SQLite state, AES-256-GCM vault, orchestrator, shell |
| `packages/web` | `@padai/web` | React 19, Vite 6, Tailwind v4, TanStack Query v5, Zustand v5, `xterm.js` | Command Center UI, file tree, `DiffCard`, `TerminalCard`, catalogs |

Root-la `scripts/check-boundaries.mjs` script moonu rules check pannum:
1. **No Cross-Workspace Relative Imports:** `packages/web` code `../../server/...` import panna koodadhu (vice versa-um koodadhu). Contracts-a `packages/web/src/types/padai.ts` & `packages/web/src/lib/api.ts`-la manually mirror pannanum.
2. **CLI Dist-Only Rule:** `bin/padai.mjs` raw `packages/*/src/` files-a import panna koodadhu; compiled `packages/server/dist/*` mattum dhaan load pannanum.
3. **Zero Dependency Version Drift:** Shared dependencies ellame root & workspace `package.json`-la same version range use pannanum.

### Practice: Scoped Commands

Full repo build/test ovvoru chinna edit-kum run panna vendiyadhu illa. Package filter use pannunga:

```powershell
# Server typecheck & unit/integration tests
pnpm --filter @padai/server typecheck
pnpm --filter @padai/server test

# Single test filter
pnpm --filter @padai/server test -- -t "prompts"

# Web typecheck & production bundle
pnpm --filter @padai/web typecheck
pnpm --filter @padai/web build

# Fast agent harness (checks boundaries + changed packages)
pnpm verify:agent
```

---

## 2. End-to-End Architecture Flow

Indha diagram `@padai/web`, `@padai/server`, SQLite, BYOK Vault, and target repository-ku naduvula data epdi flow aagudhu-nu kaatudhu:

```mermaid
flowchart TB
    subgraph Client ["@padai/web (Vite :5173 dev / Static dist prod)"]
        UI["React 19 + Tailwind v4 Pages"]
        Store["Zustand (useAppStore: 4 Themes, Modals, Layout)"]
        RQ["TanStack Query + api.ts"]
        WSClient["WebSocket Clients (/ws & /ws/terminal)"]
    end

    subgraph Server ["@padai/server (Hono + Node HTTP :4173)"]
        App["app.ts (createApp + REST Routers)"]
        Upgrade["index.ts (WS Upgrade Router)"]
        Orch["services/orchestrator.ts (streamText maxSteps:6)"]
        FS["services/workspace-fs.ts (resolveSafeWorkspacePath + chokidar)"]
        Vault["services/crypto.ts + ai-providers.ts"]
        Term["services/terminal.ts (spawn powershell / sh)"]
    end

    subgraph Storage ["Local Persistence & Target Repo"]
        DB[("SQLite (~/.padai/padai.db)")]
        Key[("~/.padai/.secret.key")]
        Repo[("Target Git Repo FS")]
    end

    UI --> RQ -->|"HTTP /api/*"| App
    UI --> WSClient <-->|"WS /ws & /ws/terminal"| Upgrade
    App --> Orch
    App --> FS
    App --> Vault
    Orch --> Vault
    Orch --> FS
    Upgrade --> Term
    Vault <--> Key
    App <--> DB
    Orch <--> DB
    FS <--> Repo
    Term <--> Repo
```

---

## 3. Backend Deep Dive (`@padai/server`)

### A. ESM `.js` Specifiers (`NodeNext`)

`packages/server/tsconfig.json` `moduleResolution: "NodeNext"` use pannudhu. Adhanala `packages/server/src/**`-la irukkira ella relative imports-um **`.js` extension** kooda dhaan irukkanum:

```ts
// Correct
import { db } from '../db/index.js';

// Wrong — runtime / tsc error varum
import { db } from '../db/index';
```

### B. Dual SQLite Schema, Column Migrations & Single-Run Seeding

`packages/server/src/db/`-la Drizzle migration runner illa, aana startup-laye idempotent migration irukku:
- `src/db/schema.ts` Drizzle table definitions-a hold pannum.
- `src/db/index.ts` startup appo raw `sqlite.exec('CREATE TABLE IF NOT EXISTS ...')` DDL run panni, `ensureColumnMigrations()` (`PRAGMA table_info(...)` + `ALTER TABLE ... ADD COLUMN`) moolama existing `~/.padai/padai.db` files-layum pudhu columns-a safe-aa add pannum.

> [!CAUTION]
> Neenga `schema.ts`-la oru pudhu table or column add pannina, **`src/db/index.ts`-la irukkira inline `CREATE TABLE` DDL + `ensureColumnMigrations()` rendume update pannanum**. Illana fresh or existing SQLite DB-la runtime error varum!

`src/db/seed.ts:ensureSeedData()` `.onConflictDoNothing()` use panni built-in 6 skills, 4 agents, and 9 prompts-a insert pannum. Idhu idempotent — `pnpm db:seed` thirumba run panna pudhu built-in rows add aagum, aana already irukkira rows overwrite aagadhu.

### C. Orchestrator & Agent Tool Loop (`src/services/orchestrator.ts`)

**Theory:**
User chat message send pannumbodhu `POST /api/workspaces/:id/chat` synchronous-aa LLM-kaga wait pannaama immediate-aa **HTTP `202 Accepted`** return pannum. Adhukku aprom `runOrchestration()` background-la run aagi `wsHub.broadcast()` vazhiya chunks stream pannum.

**Step-by-step Execution:**
1. User message immediate-aa `messages` table-la save aagi `chat:message` WS event pogum.
2. `selectSquadSequence()` prompt-la `@mention` irukka-nu paakum; illana keyword rules moolama 1 to 3 agents choose pannum (`Thalaivan`, `Kavi`, `Porul`, `Kaval`). DM channel-na single target agent mattum run aagum.
3. `resolveAgentModel()` workspace `agentModelOverrides` -> agent `defaultProvider`/`defaultModel` -> configured BYOK provider fallback order (`anthropic`, `google`, `openai`, `ollama`) check pannum. Key illana `runOfflineAssistTurn()` run aagum.
4. `runSingleAgentTurn()` workspace `AGENTS.md` (first 6000 chars), active `skills.instructionsMd`, and antha channel-oda latest 15 messages-la irundhu prior 12 messages-a context-aa load pannum.
5. Vercel AI SDK `streamText({ model, system, messages, maxSteps: 6, tools })` call pannum.

**Available Agent Tools:**
- `list_files`: `buildWorkspaceFileTree(rootPath, 3)` — 12,000 chars cap.
- `search_code`: `searchWorkspaceFiles(rootPath, query, 40)` — case-insensitive literal substring search across files (max depth 5, skips files > 250 KB, binary files, `node_modules`, `.git`, `dist`, `pnpm-lock.yaml`).
- `read_file`: `readWorkspaceFile(rootPath, filePath)` — max 256 KB read.
- `propose_file_edit`: Creates `DiffArtifact` (`pending` in `ask` mode, or immediately calls `writeWorkspaceFile` and sets `accepted` in `auto` mode).
- `propose_terminal_command`: Creates `TerminalArtifact` (`pending`).

### D. Terminal & File Watching

- **File Watcher (`workspaceWatchers`):** `chokidar` depth 4-la target repo-va watch panni `add`, `change`, `unlink` events-a `fs:changed` WS event-aa broadcast pannum.
- **Interactive Shell (`services/terminal.ts`):** `attachTerminalSocket(ws, cwd)` Windows-la `powershell.exe -NoLogo` and non-Windows-la `$SHELL -i` (`/bin/sh` fallback) `node:child_process` `spawn` moolama start pannum.

> [!NOTE]
> **[Needs Verification]**
> 1. `packages/server/src/services/terminal.ts` (`line 48-50`) currently `{ type: 'resize' }` WS messages-a handle pannaama early `return` pannidudhu (`node-pty` use pannala).
> 2. `packages/server/package.json`-la `@modelcontextprotocol/sdk` (`^1.8.0`) dependency irukku, aana codebase-la engayum import pannala (future MCP support placeholder).
> 3. Repo-la currently GitHub Actions CI workflows or `Dockerfile` / `docker-compose.yml` kedayadhu.

### E. Dual-Mode Workspace Bootstrapper (`scanner.ts` & `bootstrapper.ts`)

- **Scanner (`services/scanner.ts`):** `scanWorkspace()` `.gitignore`, `.aiignore`, `.git`, `.DS_Store`, `Thumbs.db`, `.padai` rules respect panni depth 3 varaikkum scan pannum. Meaningful files illana `mode: 'greenfield'` classify pannum; irundha `RepoProfile` + rule-based `SuggestedAgent[]` build panni BYOK key irundha `generateObject` moolama prompts refine pannum.
- **Bootstrapper (`services/bootstrapper.ts`):** `generateGreenfieldBundle()` `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`, `AGENTS.md`, and starter squad-a BYOK LLM or offline templates moolama memory-la mattum generate pannum (`POST /api/workspaces/:id/files/apply` vazhiya user DiffCard approve pannum bodhu dhaan disk write nadakkum).

---

## 4. Frontend Deep Dive (`@padai/web`)

### Theory: Theme Tokens, State & Manual Type Mirroring

`@padai/web` clean-aa 4 color themes (`dark`, `light`, `abyss`, `paper`) support pannudhu. Idhu hard-coded hex colors-ku badhila CSS custom property tokens (`packages/web/src/index.css`) use panradhala possible aagudhu:
- Surface tokens: `bg-bg-canvas`, `bg-bg-surface`, `bg-bg-elevated`, `bg-bg-interactive`, `bg-bg-terminal`
- Text & accent tokens: `text-text-primary`, `text-text-secondary`, `text-text-muted`, `text-gold`, `bg-gold-soft`, `text-on-gold`
- Borders & status: `border-border-hairline`, `text-status-success`, `text-status-danger`

Global client UI state `packages/web/src/store/useAppStore.ts` (Zustand) la irukku (`theme`, `THEME_ORDER`, `sidebarCollapsed`, `workspaceSidebarCollapsed`, `quickSwitcherOpen`, `settingsOpen`, `composerCompact`).

### Practice: Pudhu Feature / Endpoint Add Panna Rules

1. **API & Types Sync:** Server-la oru endpoint or DTO mathina, immediate-aa `packages/web/src/types/padai.ts` and `packages/web/src/lib/api.ts` update pannunga.
2. **Stage 2 Modular Components (`components/workspace/`):** `WorkspaceSetupPage.tsx` `ModeAExistingView.tsx`, `ModeBGreenfieldView.tsx`, and `SuggestedSquadGrid.tsx`-a coordinate pannum (`listAgents('', workspaceId)` workspace-scoped agents-a isolations-oda fetch pannum).
3. **Use `@/` Path Alias:** Web components ellam `@/components/...`, `@/lib/...` nu `@/` alias use pannanum.
3. **Reuse UI Primitives:** `Modal.tsx`, `ConfirmDialog.tsx`, `Toast.tsx` (`pushToast`), and `QueryErrorState.tsx` reuse pannunga.
4. **Theme-Safe Styling:** Pudhu UI elements ezhudhumbodhu `bg-slate-900` mathiri hard-coded colors avoid panni `bg-bg-surface` / `text-text-primary` tokens use pannunga, appo dhaan 4 themes-layum clean-aa irukkum.

---

## 5. Security & Filesystem Guardrails

### Path Traversal Prevention (`resolveSafeWorkspacePath`)

User or LLM agent `../../etc/passwd` or `C:\Windows\...` mathiri path anuppinaalum, `packages/server/src/services/workspace-fs.ts` adha block pannum:

```ts
export function resolveSafeWorkspacePath(rootPath: string, relativePath: string): string {
  const root = path.resolve(rootPath);
  const candidate = path.resolve(root, relativePath);
  const rel = path.relative(root, candidate);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error(`Path escapes workspace root: ${relativePath}`);
  }
  return candidate;
}
```

### BYOK Encryption (`services/crypto.ts`)

- Master key file: `~/.padai/.secret.key` (32 bytes hex, `0o600`).
- Cipher: `aes-256-gcm` with fresh 12-byte IV + auth tag.
- Stored format: JSON string `{"v":1,"iv":"...","tag":"...","data":"..."}`.

---

## 6. Testing & Verification Scripts

### Test DB Isolation (Very Important!)

Server tests run pannumbodhu user-oda real `~/.padai/padai.db` touch aaga koodadhu. Adhanala `packages/server/src/__tests__/server.test.ts` mathiri:
1. `process.env.PADAI_HOME` and `process.env.PADAI_DB_PATH`-a temp folder-ku set pannunga.
2. Adhukku aprom dhaan `createApp()` module-a dynamically `await import('../app.js')` pannunga!

### Verification Workflow

```powershell
# 1. Check cross-package imports & version drift
pnpm check:boundaries

# 2. Run typecheck + tests for changed workspaces (or --all)
pnpm verify:agent --all

# 3. Direct package test runs
pnpm --filter @padai/server test
pnpm --filter @padai/web test
```

> [!NOTE]
> `packages/web/src/__tests__/app.test.ts` (theme cycling & Zustand store state) and `i18n.test.ts` (English/Tamil translation parity) exist aagudhu. So `pnpm --filter @padai/web test` actual Vitest suites-a run pannum!

---

> [English](../en/02-DEVELOPER-GUIDE.md) | **Tanglish** | [தமிழ்](../ta/02-DEVELOPER-GUIDE.md) · [← Previous: User Guide](./01-USER-GUIDE.md) | [Next: API & Data Reference →](./03-API-AND-DATA-REFERENCE.md)
