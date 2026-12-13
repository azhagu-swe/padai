# 01. User Guide — Using PadAI (படை)

> **Language:** **English** | [Tanglish](../tanglish/01-USER-GUIDE.md) | [தமிழ்](../ta/01-USER-GUIDE.md)
> **Navigation:** Previous: *Start* | [Next: Developer Guide →](02-DEVELOPER-GUIDE.md)

PadAI (**படை**) is a local-first engineering workspace where you manage a squad of specialized AI agents against your own codebase. Everything—your API keys, conversation history, prompts, skills, and workspaces—stays on your machine.

---

## 1. Installation & First Launch

### Theory
PadAI runs as a single local server (`@padai/server` on port `4173`) that serves the compiled React web application (`packages/web/dist`), REST APIs, and live WebSocket streams. On startup, it automatically initializes a SQLite database at `~/.padai/padai.db` and seeds default agents, skills, and prompt templates.

### Practice
Ensure you have **Node.js `v22+`**, **pnpm `v9+`**, and **Git** installed, then run:

```powershell
pnpm install
pnpm build
pnpm start
```

Open **http://localhost:4173** in your browser. To run on a different port:

```powershell
node bin/padai.mjs start --port 4500
```

> [!NOTE]
> For active development with hot reload, run `pnpm dev` from the repository root and open **http://localhost:5173**. Vite proxies `/api` and `/ws` requests to `127.0.0.1:4173`.

---

## 2. The 4-Stage Workspace Workflow

<SvgDiagram
  src="/diagrams/01-four-stage-workflow.svg"
  alt="PadAI 4-stage local workspace workflow from Initialize and Scan & Squad to BYOK Vault and Command Center"
  caption="4-stage progression: Initialize → Scan & Assemble Squad → BYOK Vault (or Skip for $0 Offline Assist) → Command Center"
  aspectRatio="960 / 540"
/>

### Stage 1: Workspace Initialize (`/workspace`)

**Theory:** Before agents can read or edit files, PadAI registers a local directory as a workspace in SQLite and starts a `chokidar` file watcher on it.

**Practice:**
1. **Open Local Folder:** Paste a folder path or click **Browse** (`GET /api/workspaces/browse-dirs`) to navigate directories (including switching Windows drive letters like `C:\` and `F:\`).
2. **Clone GitHub Repository:** Switch to the Clone tab, provide a Git URL, parent directory, and optional folder name. PadAI runs `git clone --progress` and streams live clone percentages over `/ws`.
3. **Recent Workspaces:** Re-open previously indexed repositories directly into Setup or Command Center.

### Stage 2: Dual-Mode Workspace Bootstrapper (`/workspace/:id/setup`)

**Theory:** PadAI scans your target directory (`POST /api/workspaces/:id/scan`), ignoring `.git`, `.DS_Store`, `Thumbs.db`, `.padai`, and `.gitignore`/`.aiignore` entries, and adapts automatically to the folder state:
- **Existing Repository Mode (`existing`):** Extracts languages, frameworks, databases, test runners, package manager, and existing agent docs (`AGENTS.md`, `CLAUDE.md`, `.cursorrules`), then recommends tailored specialist agents bound to matching skills (with optional BYOK LLM refinement).
- **Greenfield Project Mode (`greenfield`):** When zero source or manifest files remain, collects your project goal and optional stack/audience, generates 4 foundational documents (`docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`, `AGENTS.md`) plus a starter squad, and previews every file in `DiffCard` gates before writing to disk.

**Practice:**
1. **In Existing Mode (`existing`):** Review detected stack badges, toggle suggested squad specialists (such as `Thalaivan`, `Kaval`, `Kavi UI`, `Porul API`, `Schema Guard`, `QA Sentinel`, `Release Ops`), edit any agent's system prompt, and click **Create Selected Agents & Enter Command Center**.
2. **In Greenfield Mode (`greenfield`):** Fill out the discovery form, click **Generate Blueprint**, review each generated document inside `DiffCard` (Unified/Split view, individual Accept/Reject), toggle your starter squad, and click **Approve Docs & Launch Workspace**.
3. If no BYOK key is configured yet, both modes still work via deterministic offline templates, and a **Configure AI Keys (BYOK)** option lets you jump to Stage 3 first.

### Stage 3: BYOK Credentials Vault (`/workspace/:id/byok` or `/keys`)

**Theory:** PadAI never routes keys through a third-party proxy. Keys you save are encrypted locally using **AES-256-GCM** with a master key stored in `~/.padai/.secret.key` (`0o600` permissions) and saved in SQLite (`byok_keys`). If a provider is not in the vault, PadAI checks environment variables (`ANTHROPIC_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY` / `GEMINI_API_KEY`, `OPENAI_API_KEY`).

**Practice:**
1. Choose from **Claude (Anthropic)**, **Gemini (Google)**, **OpenAI**, or **Local Llama (Ollama)**.
2. Enter your API key (or Ollama base URL, defaulting to `http://localhost:11434`, where clicking refresh fetches installed local models via `/api/tags`).
3. Click **Verify & Save**. PadAI tests the credential and masks it in all responses (for example, `sk-ant••••3456`).
4. Optionally configure **Per-Agent Model Overrides** so different agents run on different providers or models.

> [!TIP]
> If no BYOK key or environment variable is configured, PadAI automatically uses **Offline Workspace Assist**, inspecting real files in your repository and generating sample `DiffCard` and `TerminalCard` proposals so you can test the workflow with zero API spend.

<SvgDiagram
  src="/diagrams/03-byok-vault-flow.svg"
  alt="PadAI AES-256-GCM BYOK Vault and Offline Assist resolution flow"
  caption="Encrypted key lifecycle: ~/.padai/.secret.key → AES-256-GCM → byok_keys → Cloud/Ollama or $0 Offline Workspace Assist"
  aspectRatio="960 / 540"
/>

---

## 3. Command Center (`/workspace/:id`)

Command Center is a three-pane engineering studio:

- **Left Explorer Pane (collapsible):** Channels (`#squad-group` and direct `@Agent` channels with live `idle` / `thinking` / `coding` dots) and a live `chokidar` repository file tree with Git status badges (`M`, `A`, `U`, `D`). Click any file to open a syntax-styled file preview modal.
- **Center Conversation Timeline & Composer:** Multi-agent streaming chat, handoff dividers, interactive `DiffCard` and `TerminalCard` gates, `@Agent` mention chips, and `/ Prompts` quick-insert templates.
- **Right Execution Stage / `44px` Dock:** Toggle between **Squad Inspector** (`Turn X / Y` scrubber, channel token counter, active skill toggles, per-agent model overrides) and the live embedded **Terminal** (`xterm.js`).

### Multi-Agent Routing & Multi-Turn History

**Theory:** In `#squad-group`, PadAI routes tasks automatically: if you `@mention` specific agents, only those agents run in sequence; otherwise, `selectSquadSequence` selects `Thalaivan` plus matching specialists (`Kavi` for frontend, `Porul` for backend/DB/Docker, `Kaval` for tests/security/review), capped at 3 agents per turn with handoff context passed between them. Each agent receives the last 12 messages in the active channel as multi-turn conversation history.

**Practice:**
- Use `#squad-group` for multi-agent collaboration (e.g., `@Porul @Kaval add input validation and tests for /api/skills`).
- Switch to a direct `@Agent` channel in the left pane for focused 1-on-1 iteration.
- Use the **Turn X / Y** `Prev` / `Next` controls in the right **Squad Inspector** to step through agent responses chronologically.

### Interactive Diff Cards (`DiffCard`) & Safety Modes

**Theory:** When an agent calls `propose_file_edit`, PadAI checks the workspace `safetyMode`:
- **Ask Before Editing Files (`ask`, default):** Stores a `pending` `DiffArtifact` so nothing touches disk until you review it.
- **Auto-Apply (`auto`):** Immediately writes the file to disk and marks the diff `accepted`.

**Practice:**
1. Click the shield/zap pill in the Command Center header to switch between **Ask Before Editing Files** and **Auto-Apply**.
2. On any `DiffCard`, switch between **Unified** and **Split** diff views, copy the patch with **Copy Diff**, and click **Accept** (writes to disk via `POST /api/workspaces/:id/artifacts/diff` and triggers a live file tree refresh) or **Reject**.
3. If an agent proposes multiple pending diffs in one message, use the **Accept All Pending** banner to apply them in batch.

> [!WARNING]
> **Auto-Apply** writes proposed files immediately without waiting for your click. Keep **Ask Before Editing Files** enabled when running broad refactors.

<SvgDiagram
  src="/diagrams/04-safety-gates.svg"
  alt="PadAI DiffCard and TerminalCard human-in-the-loop safety gates"
  caption="Ask vs. Auto-Apply routing for DiffCard file proposals and TerminalCard shell commands"
  aspectRatio="960 / 560"
/>

### Interactive Terminal Cards (`TerminalCard`) & Embedded Shell

**Theory:** Agents can propose shell commands via `propose_terminal_command`, rendering a collapsible `TerminalCard` with a `Pending Gate` badge. Separately, the **Terminal** tab in the right pane opens an interactive shell over WebSocket (`/ws/terminal`) rooted in your workspace folder.

**Practice:**
1. Review the command and reason on a `TerminalCard`, then click **Run Command** (executes inside `ws.rootPath` with a 30-second timeout and 512 KB output buffer) or **Skip**.
2. Open the **Terminal** icon in the right `44px` dock for an interactive PowerShell (`powershell.exe -NoLogo` on Windows) or `$SHELL` session.

> [!NOTE]
> **[Needs Verification]:** Browser terminal resize events (`{ type: 'resize' }`) are currently no-ops on the server (`packages/server/src/services/terminal.ts:48`), because PadAI spawns shells with `node:child_process` rather than `node-pty`. Output wraps normally, though column/row-aware TUI apps may not detect viewport resizes.

### Workspace Rescan, Export Markdown & Clear Channel

In the Command Center top bar:
- **Rescan (`RefreshCw` icon):** Re-runs `scanner.ts` (`POST /api/workspaces/:id/rescan`) to refresh detected tech stack badges after adding dependencies or files.
- **Export Markdown (`Download` icon):** Downloads the active channel's conversation transcript as `<workspace>-<channel>.md`.
- **Clear Channel (`Trash2` icon):** Opens a confirmation dialog and deletes all persisted messages in the active channel (`DELETE /api/workspaces/:id/messages?channel=...`).

---

## 4. Built-In Squad, Skills & Prompts Catalogs

PadAI seeds these resources into SQLite on first run, and you can create, edit, duplicate, or delete items from the sidebar navigation:

| Catalog | Route | Built-In Items |
| :--- | :--- | :--- |
| **Agents** | `/agents` | **4:** `Thalaivan` (Lead Architect), `Kavi` (Frontend & UI Engineer), `Porul` (Backend & DB Engineer), `Kaval` (QA & Security Reviewer) |
| **Skills** | `/skills` | **6:** `Codebase Architect`, `Full-Stack Feature Builder`, `Unit & Integration Tester`, `Security & Lint Auditor`, `Git & PR Release Specialist`, `Docker & CI/CD Engineer` |
| **Prompts** | `/prompts` | **9:** `Architecture RFC & API Contract`, `React Component & Responsive Audit`, `REST & SQLite Endpoint Hardening`, `Vitest Edge-Case Test Suite`, `OWASP Security & Secret Scan`, `PR Summary & Conventional Commit`, `Principal UI/UX & Frontend Audit (Two-Phase)`, `Principal Technical Documentation Generator`, `Agent-Native Codebase & Context Blueprint` |

---

## 5. Themes, Settings & Keyboard Shortcuts

| Shortcut / Control | Action | Details |
| :--- | :--- | :--- |
| `⌘K` / `Ctrl+K` | **Quick Switcher** | Jump to any workspace, `/agents`, `/skills`, `/prompts`, `/keys`, `/docs`, settings, or switch themes |
| `⌘,` / `Ctrl+,` | **Settings Modal** | Pick a theme, collapse outer/inner navigation rails, toggle compact chat composer, or jump to setup pages |
| `Enter` / `Shift+Enter` | **Send / Newline** | Send message or insert a newline in the Command Center composer |

### Available Themes (in `SettingsModal` & Top Bar)

- **`dark` (Dark — Deep Obsidian):** `#0A0E17` canvas, `#111827` surface, `#F59E0B` gold accent
- **`light` (Light — Crisp Studio):** `#F8FAFC` canvas, `#FFFFFF` surface, `#D97706` amber accent
- **`abyss` (Abyss — Deep Trench Navy):** `#050816` canvas, `#0B1126` surface, `#38BDF8` sky accent
- **`paper` (Paper — Warm Editorial):** `#F3EDE2` canvas, `#FCF9F2` surface, `#B45309` warm ochre accent
