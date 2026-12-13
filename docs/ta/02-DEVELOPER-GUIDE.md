> **Navigation:** [English](../en/02-DEVELOPER-GUIDE.md) | [Tanglish](../tanglish/02-DEVELOPER-GUIDE.md) | **தமிழ்**
>
> **Chapters:** [Previous: 01 User Guide](./01-USER-GUIDE.md) | [Next: 03 API & Data Reference](./03-API-AND-DATA-REFERENCE.md)

---

# PadAI (படை) — டெவலப்பர் கையேடு (Developer Guide)

இந்தக் கையேடு PadAI monorepo-வின் உள் கட்டமைப்பு (Architecture), cross-package விதிகள், backend orchestration மற்றும் frontend state management ஆகியவற்றை விளக்குகிறது.

---

## 1. Monorepo அமைப்பு (Workspace Topology — Theory)

PadAI ஒரு `pnpm` monorepo ஆகும். அனைத்து packages-உம் strict TypeScript ESM-இல் எழுதப்பட்டுள்ளன (`tsconfig.base.json`).

| Path | Package Name | Stack | முக்கியப் பொறுப்பு |
| :--- | :--- | :--- | :--- |
| `bin/padai.mjs` | `padai` (CLI) | Node 22+ ESM | Production server (`PADAI_WEB_DIST`) அல்லது `seed` இயக்குதல் |
| `packages/server` | `@padai/server` | Hono, `ws`, Drizzle ORM, `better-sqlite3`, Vercel AI SDK `ai` | REST + WebSocket API, SQLite state, AES-256-GCM vault, Orchestrator, Shell PTY |
| `packages/web` | `@padai/web` | React 19, Vite 6, Tailwind CSS v4, TanStack Query v5, Zustand v5, `xterm.js` | Command Center SPA, File tree, `DiffCard`, `TerminalCard`, Catalogs, Docs reader |
| `scripts/` | Root Scripts | Node ESM | `verify-agent.mjs` (fast CI harness) & `check-boundaries.mjs` (isolation check) |

```mermaid
flowchart TD
    CLI["bin/padai.mjs"] -->|imports compiled dist/| SRV["packages/server/dist/"]
    WEB["packages/web (Vite :5173)"] -->|dev proxy /api & /ws| SRV_SRC["packages/server (:4173)"]
    SRV_SRC -->|prod static PADAI_WEB_DIST| WEB_DIST["packages/web/dist/"]
    WEB_TYPES["packages/web/src/types/padai.ts"] -.->|manual contract mirror| SRV_SCHEMA["packages/server/src/{db/schema.ts,services/orchestrator.ts}"]
```

> [!IMPORTANT]
> **Workspace Isolation Rule:** `packages/web` மற்றும் `packages/server` இடையே நேரடி relative imports (`../../server/...`) ஒருபோதும் இருக்கக் கூடாது. `pnpm check:boundaries` இதைச் சரிபார்க்கிறது.

---

## 2. `@padai/server` உள் கட்டமைப்பு (Backend Theory & Practice)

### 2.1 ESM & Module Resolution (`.js` Specifiers)

`packages/server/tsconfig.json` `module: "NodeNext"` பயன்படுத்துகிறது. எனவே TypeScript source கோப்புகளில் (`packages/server/src/**`) relative import செய்யும் போது கண்டிப்பாக `.js` extension சேர்க்க வேண்டும்:

```ts
// சரி (Correct)
import { db } from '../db/index.js';

// தவறு (Runtime-இல் ERR_MODULE_NOT_FOUND வரும்)
import { db } from '../db/index';
```

### 2.2 App Factory & Static Serving

`packages/server/src/app.ts`-இல் உள்ள `createApp()`:
1. முதலில் `ensureSeedData()` அழைத்து built-in data இருப்பதை உறுதி செய்கிறது.
2. `/api/*`-க்கு CORS apply செய்கிறது.
3. Routes-ஐ mount செய்கிறது: `/api/health`, `/api/skills`, `/api/agents`, `/api/prompts`, `/api/byok`, `/api/workspaces`, மற்றும் `/api/docs`.
4. `PADAI_WEB_DIST` set செய்யப்பட்டிருந்தாலோ அல்லது `NODE_ENV === 'production'` ஆக இருந்தாலோ மட்டுமே `packages/web/dist` static files-ஐ serve செய்கிறது.

### 2.3 Dual-Source SQLite Schema & Migrations (கவனிக்க வேண்டிய விதி)

PadAI-இல் Drizzle migration runner இல்லை; ஆனால் startup-இல் idempotent column migration உள்ளது. எனவே புதிய table அல்லது column சேர்க்கும் போது **மூன்று இடங்களிலும்** மாற்றம் செய்ய வேண்டும்:
1. `packages/server/src/db/schema.ts` — Drizzle `sqliteTable` வரையறை.
2. `packages/server/src/db/index.ts` — Startup-இல் இயங்கும் inline `CREATE TABLE IF NOT EXISTS ...` SQLite DDL.
3. `packages/server/src/db/index.ts` (`ensureColumnMigrations`) — பழைய `~/.padai/padai.db` கோப்புகளுக்கு `PRAGMA table_info(...)` + `ALTER TABLE ... ADD COLUMN` மூலம் பாதுகாப்பாக column சேர்த்தல்.

### 2.4 BYOK AES-256-GCM Vault (`crypto.ts` & `ai-providers.ts`)

`packages/server/src/services/crypto.ts`:
- `getMasterKey()`: `PADAI_HOME` (default `~/.padai`) உள்ள `.secret.key` கோப்பிலிருந்து 32-byte hex key-ஐப் படிக்கிறது; இல்லையெனில் புதிதாக உருவாக்கி `0o600` permission உடன் சேமிக்கிறது.
- `encryptSecret(plaintext)`: 12-byte random IV + `aes-256-gcm` cipher + auth tag ஆகியவற்றை `{ v: 1, iv, tag, data }` JSON-ஆக மாற்றுகிறது.
- `getCredentialForProvider(provider)`: முதலில் `byok_keys` table-ஐப் பார்க்கும்; இல்லையெனில் environment variables-ஐ fallback-ஆக எடுக்கும்.

### 2.5 Orchestrator Engine (`orchestrator.ts`)

`POST /api/workspaces/:id/chat` உடனடியாக HTTP `202` திருப்பி அனுப்பிவிட்டு, `runOrchestration` function-ஐ asynchronous-ஆக இயக்கும்:

```mermaid
flowchart TD
    A["POST /api/workspaces/:id/chat (202)"] --> B["User message SQLite-இல் சேமிப்பு + WS broadcast"]
    B --> C{"Channel & @mentions ஆய்வு"}
    C -->|Direct channel / @agent| D["குறிப்பிட்ட Agent மட்டும்"]
    C -->|#squad-group| E["Keyword + Role அடிப்படையில் 1-3 Agents"]
    D --> F{"BYOK Key உள்ளதா?"}
    E --> F
    F -->|இல்லை| G["runOfflineAssistTurn (Offline Workspace Assist)"]
    F -->|உள்ளது| H["runSingleAgentTurn: கடைசி 12 turns + streamText (maxSteps: 6)"]
    H --> I["Tools: list_files, search_code, read_file, propose_file_edit, propose_terminal_command"]
    I --> J["WS: agent:status / chat:chunk / chat:message / chat:handoff"]
```

- **History Window:** `messages` table-இலிருந்து சமீபத்திய 15 rows எடுக்கப்பட்டு, current prompt duplicate நீக்கப்பட்டு, கடைசி **12** prior messages (ஒவ்வொன்றும் max 4000 characters) `streamText` model-க்கு அனுப்பப்படுகின்றன.
- **Path Safety:** `read_file` மற்றும் `propose_file_edit` இரண்டும் `packages/server/src/services/workspace-fs.ts`-இல் உள்ள `resolveSafeWorkspacePath(rootPath, relativePath)` வழியாக மட்டுமே disk-ஐ அணுகும். Workspace root-க்கு வெளியே உள்ள paths (`../`) தடுக்கப்படும்.

### 2.6 File Watcher & Terminal Shell

- **File Watcher (`workspace-fs.ts`):** `chokidar` மூலம் workspace மாற்றங்களைக் கண்காணித்து `fs:changed` WebSocket event அனுப்புகிறது.
- **Terminal (`terminal.ts`):** `/ws/terminal?workspaceId=...` இணையும் போது `child_process.spawn` மூலம் Windows-இல் `powershell.exe -NoLogo` (மற்ற OS-களில் `$SHELL -i`) தொடங்குகிறது.

### 2.7 Dual-Mode Workspace Bootstrapper (`scanner.ts` & `bootstrapper.ts`)

- **Scanner (`packages/server/src/services/scanner.ts`):** `scanWorkspace()` `.gitignore`/`.aiignore` விதிகளை மதித்து depth 3 வரை scan செய்கிறது. Meaningful source/manifest கோப்புகள் இல்லையெனில் `mode: 'greenfield'` என வகைப்படுத்தும்; இல்லையெனில் `RepoProfile` + rule-based `SuggestedAgent[]` உருவாக்கி BYOK key இருந்தால் `generateObject` மூலம் prompt-களைச் செம்மைப்படுத்தும்.
- **Bootstrapper (`packages/server/src/services/bootstrapper.ts`):** `generateGreenfieldBundle()` BYOK LLM அல்லது offline templates மூலம் `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`, `AGENTS.md` மற்றும் starter squad-ஐ நினைவகத்தில் மட்டும் உருவாக்கும் (DiffCard-இல் பயனர் அங்கீகரித்த பிறகே `POST /api/workspaces/:id/files/apply` வழியாக disk-இல் எழுதும்).

---

## 3. `@padai/web` உள் கட்டமைப்பு (Frontend Theory & Practice)

### 3.1 Tech Stack & Proxy

- **Router:** `packages/web/src/App.tsx` (`/workspace`, `/workspace/:id`, `/workspace/:id/setup`, `/agents`, `/skills`, `/prompts`, `/keys`, `/docs`, `/docs/:lang/:slug`).
- **Stage 2 Components (`components/workspace/`):** `WorkspaceSetupPage.tsx` ஆனது `ModeAExistingView.tsx`, `ModeBGreenfieldView.tsx`, மற்றும் `SuggestedSquadGrid.tsx` ஆகியவற்றை ஒருங்கிணைக்கிறது (`listAgents('', workspaceId)` workspace-scoped agents-ஐத் தனித்துப் பெறுகிறது).
- **Dev Proxy (`packages/web/vite.config.mjs`):** Port `5173`-இல் இயங்கும் Vite dev server, `/api/*` மற்றும் `/ws*` request-களை `127.0.0.1:4173`-க்கு forward செய்கிறது. எனவே frontend dev மட்டும் இயக்கினால் API வேலை செய்யாது; backend-உம் `:4173`-இல் இயங்க வேண்டும்.

### 3.2 State, Themes & Shortcuts

- **Zustand (`packages/web/src/store/useAppStore.ts`):**
  - `THEME_ORDER = ['dark', 'light', 'abyss', 'paper']` — `localStorage` (`padai-theme`) மற்றும் `<html data-theme="...">` attribute-ஐப் புதுப்பிக்கிறது.
  - `sidebarCollapsed`, `workspaceSidebarCollapsed`, `composerCompact`, `settingsOpen`, `quickSwitcherOpen`, `agentStatuses`.
- **Tailwind CSS v4 Tokens (`packages/web/src/index.css`):** `bg-bg-canvas`, `bg-bg-surface`, `bg-bg-elevated`, `text-text-primary`, `text-text-secondary`, `border-border-hairline`, `text-gold`, `bg-gold-soft`, `bg-bg-terminal` ஆகிய CSS variables 4 themes-க்கும் ஏற்றவாறு மாறும்.
- **Global Shortcuts (`AppShell.tsx`):** `window` keydown listener வழியாக `⌘K`/`Ctrl+K` (Quick Switcher) மற்றும் `⌘,`/`Ctrl+,` (Settings Modal) இயக்கப்படுகின்றன.

### 3.3 Manual Contract Sync

`packages/web/src/types/padai.ts` மற்றும் `packages/web/src/lib/api.ts` ஆகியவை server-இன் DTO shapes (`Workspace`, `Skill`, `Agent`, `PromptTemplate`, `DiffArtifact`, `TerminalArtifact`, `WsServerEvent`, `DocDocumentResponse`) ஆகியவற்றை mirror செய்கின்றன. Server API-இல் ஏதேனும் மாற்றம் செய்தால், உடனடியாக இந்த இரண்டு கோப்புகளையும் update செய்ய வேண்டும்.

---

## 4. Development & Verification Commands (Practice)

முழு repo-வையும் build/test செய்வதற்குப் பதிலாக scope-க்கு ஏற்ற filtered commands பயன்படுத்துங்கள்:

| நோக்கம் | Command (PowerShell) |
| :--- | :--- |
| மாற்றப்பட்ட packages மட்டும் check செய்ய | `pnpm verify:agent` |
| அனைத்து packages-உம் check செய்ய | `pnpm verify:agent --all` |
| Cross-package boundary check | `pnpm check:boundaries` |
| Server typecheck & tests | `pnpm --filter @padai/server typecheck; if ($?) { pnpm --filter @padai/server test }` |
| குறிப்பிட்ட server test மட்டும் இயக்க | `pnpm --filter @padai/server test -- -t "prompts"` |
| Web typecheck & tests | `pnpm --filter @padai/web typecheck; if ($?) { pnpm --filter @padai/web test }` |

### Test DB Isolation விதி (மிக முக்கியம்!)

Server tests எழுதும் போது, எந்தவொரு server module-ஐயும் import செய்வதற்கு **முன்பே** `PADAI_HOME` மற்றும் `PADAI_DB_PATH` environment variables-ஐத் தற்காலிக folder-க்கு (`os.tmpdir()`) set செய்ய வேண்டும். இல்லையெனில் உங்கள் நிஜ `~/.padai/padai.db` பாதிக்கப்படும்!

```ts
import os from 'node:os';
import path from 'node:path';

const tmpDir = path.join(os.tmpdir(), `padai-test-${Date.now()}`);
process.env.PADAI_HOME = tmpDir;
process.env.PADAI_DB_PATH = path.join(tmpDir, 'padai.db');

// இதற்குப் பிறகே app.ts-ஐ dynamic import செய்யவும்
const { createApp } = await import('../app.js');
```

---

## 5. [Needs Verification] குறிப்புகள்

> [!WARNING]
> கீழ்க்காணும் தொழில்நுட்பக் குறிப்புகள் codebase-இல் கவனிக்கப்பட்டவை `[Needs Verification]`:
> - `packages/server/package.json`-இல் `@modelcontextprotocol/sdk` உள்ளது, ஆனால் source files எங்கும் import செய்யப்படவில்லை.
> - `packages/server/src/services/terminal.ts` (`line 48`)-இல் `{ type: 'resize' }` message handle செய்யப்படாமல் return ஆகிறது (`node-pty` இல்லை).
> - `packages/web/src/__tests__/app.test.ts` (Zustand theme & state tests) மற்றும் `i18n.test.ts` (English/Tamil translation parity) ஆகிய Vitest test files உள்ளன.
> - Repo-இல் CI workflows (`.github/workflows`), `Dockerfile`, அல்லது `.env.example` இல்லை.
