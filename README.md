# PadAI — படை (Local-First BYOK Multi-Agent Engineering Workspace)

> **Language:** **English** | [Tanglish](docs/tanglish/01-USER-GUIDE.md) | [தமிழ்](docs/ta/01-USER-GUIDE.md)

**PadAI** (*pronounced pa-dai — from the Tamil word **"படை"**, meaning Squad / Task Force*) is a local-first, MIT-licensed multi-agent engineering workspace. It pairs a 4-stage project workflow with encrypted Bring-Your-Own-Key (BYOK) LLM routing, SQLite persistence, deterministic repository scanning, interactive unified/split code diff gates, and an embedded terminal.

---

## 30-Second Quickstart

**Prerequisites:** Node.js `v22+`, `pnpm` `v9+`, and Git on `PATH`.

```powershell
pnpm install
pnpm build
pnpm start
```

Open **http://localhost:4173** in your browser (or specify a custom port with `node bin/padai.mjs start --port 4173`).

> [!TIP]
> Want to try PadAI before adding an API key? Click **Skip BYOK & Launch** during workspace setup—Command Center runs in **Offline Workspace Assist** mode using real repository files and interactive Diff/Terminal cards.

---

## Key Capabilities

- **4-Stage Local Workflow:** Initialize a local folder or clone a Git repo (`/workspace`), auto-scan tech stack & assemble a squad (`/workspace/:id/setup`), configure encrypted AI keys (`/keys` or `/workspace/:id/byok`), and collaborate in Command Center (`/workspace/:id`).
- **Built-In Squad & Catalogs:** Ships with **4 agents** (`Thalaivan`, `Kavi`, `Porul`, `Kaval`), **6 engineering skills**, and **9 prompt templates**, all customizable via SQLite-backed CRUD pages (`/agents`, `/skills`, `/prompts`).
- **Multi-Turn Agent Orchestration & Tools:** Routes `#squad-group` mentions or `@Agent` direct messages with the last 12 channel messages as context and tools for `list_files`, `search_code`, `read_file`, `propose_file_edit`, and `propose_terminal_command`.
- **Human-in-the-Loop Safety Gates:** Toggle **Ask Before Editing Files** (`ask`) vs. **Auto-Apply** (`auto`). Review proposals in **Unified / Split Diff Cards** (`DiffCard`) and **Terminal Command Cards** (`TerminalCard`) before writing to disk or running commands.
- **Encrypted BYOK Vault:** Stores Claude (Anthropic), Gemini (Google), OpenAI, and local Ollama credentials encrypted with **AES-256-GCM** (`~/.padai/.secret.key`) inside `~/.padai/padai.db`, with per-agent model overrides.
- **Workspace Utilities:** Live `chokidar` file tree with Git status badges (`M`, `A`, `U`, `D`), embedded `xterm.js` shell, workspace **Rescan**, channel **Clear** & **Export Markdown**, `Turn X / Y` scrubber, `⌘K` Quick Switcher, and `⌘,` Settings across **4 themes** (`dark`, `light`, `abyss`, `paper`).

---

## Documentation Hub

Browse the complete multi-language documentation suite in English, Tanglish, or Tamil:

| Guide | English | Tanglish | தமிழ் (Tamil) |
| :--- | :--- | :--- | :--- |
| **01. User Guide** *(Setup, 4 Stages, Diff/Terminal Gates, Shortcuts, Themes)* | [Read English](docs/en/01-USER-GUIDE.md) | [Read Tanglish](docs/tanglish/01-USER-GUIDE.md) | [தமிழில் படிக்க](docs/ta/01-USER-GUIDE.md) |
| **02. Developer Guide** *(Monorepo Architecture, Orchestrator, Security, UI)* | [Read English](docs/en/02-DEVELOPER-GUIDE.md) | [Read Tanglish](docs/tanglish/02-DEVELOPER-GUIDE.md) | [தமிழில் படிக்க](docs/ta/02-DEVELOPER-GUIDE.md) |
| **03. API & Data Reference** *(SQLite ER Schema, REST Endpoints, WebSockets)* | [Read English](docs/en/03-API-AND-DATA-REFERENCE.md) | [Read Tanglish](docs/tanglish/03-API-AND-DATA-REFERENCE.md) | [தமிழில் படிக்க](docs/ta/03-API-AND-DATA-REFERENCE.md) |
| **04. Contributing & Troubleshooting** *(Verification, Boundaries, Known Gaps)* | [Read English](docs/en/04-CONTRIBUTING-AND-TROUBLESHOOTING.md) | [Read Tanglish](docs/tanglish/04-CONTRIBUTING-AND-TROUBLESHOOTING.md) | [தமிழில் படிக்க](docs/ta/04-CONTRIBUTING-AND-TROUBLESHOOTING.md) |

- **Language Folders:** [docs/en/](docs/en/) | [docs/tanglish/](docs/tanglish/) | [docs/ta/](docs/ta/)
- **Agent-Native Context Docs:** [AGENTS.md](AGENTS.md) | [docs/ai/](docs/ai/) | [docs/TECHNICAL_DOCUMENTATION.md](docs/TECHNICAL_DOCUMENTATION.md)

---

## Architecture Snapshot

```mermaid
flowchart LR
  UI["@padai/web (React 19 + Vite + Tailwind v4)"] -- "REST /api/* & WS /ws" --> API["@padai/server (Hono + ws :4173)"]
  UI -- "WS /ws/terminal" --> SHELL["Shell Session (terminal.ts)"]
  API --> DB[("SQLite (~/.padai/padai.db)")]
  API --> VAULT["AES-256-GCM Vault (~/.padai/.secret.key)"]
  API --> FS["Target Repo (chokidar + simple-git)"]
  API --> AI["Vercel AI SDK (Anthropic / Google / OpenAI / Ollama)"]
```

---

## Development Commands

| Task | Command | Notes |
| :--- | :--- | :--- |
| **Dev Mode (Hot Reload)** | `pnpm dev` | Runs `@padai/server` (`:4173`) and `@padai/web` (`:5173`) in parallel |
| **Fast Agent Verification** | `pnpm verify:agent` | Typechecks & tests changed workspaces (`--all` for full repo) |
| **Boundary Check** | `pnpm check:boundaries` | Enforces workspace isolation & manual type sync checks |
| **Server Tests** | `pnpm --filter @padai/server test` | Runs Vitest integration suite against isolated temp DB |
| **Seed Database** | `pnpm db:seed` | Idempotently seeds 6 skills, 4 agents, and 9 prompts |

---

## License

PadAI is released under the **MIT License** (`"license": "MIT"` in [package.json](package.json)).
