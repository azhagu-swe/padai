> [English](../en/01-USER-GUIDE.md) | **Tanglish** | [தமிழ்](../ta/01-USER-GUIDE.md) · Previous | [Next: Developer Guide →](./02-DEVELOPER-GUIDE.md)

# PadAI (படை) — User Guide (Tanglish)

Vanakkam! **PadAI (படை)** app-oda complete User Guide-ku welcome. Indha guide-la PadAI-na enna, unga local machine-la idha epdi setup panni run pannanum, BYOK API keys epdi safely store pannanum, aprom multi-agent squad kooda epdi code review, editing, and terminal tasks pannaalam-nu step-by-step-aa paakalam.

---

## Table of Contents

1. [PadAI-na Enna? (Theory)](#1-padai-na-enna-theory)
2. [Quick Start: Installation & Launch (Practice)](#2-quick-start-installation--launch-practice)
3. [BYOK Vault Setup (`/keys`)](#3-byok-vault-setup-keys)
4. [Workspace Onboarding & Setup (`/workspace`)](#4-workspace-onboarding--setup-workspace)
5. [Command Center Walkthrough (`/workspace/:id`)](#5-command-center-walkthrough-workspaceid)
6. [Agents, Skills & Prompt Library](#6-agents-skills--prompt-library)
7. [Themes & Keyboard Shortcuts](#7-themes--keyboard-shortcuts)

---

## 1. PadAI-na Enna? (Theory)

Simple-aa sollanum na, **PadAI** oru **Local-First, BYOK (Bring Your Own Key) Multi-Agent Engineering Workspace**. Cloud IDE-la source code upload panni subscription pay panradhukku badhila, ellame unga own laptop/desktop-laye run aagum:

- **100% Local State:** Unga workspaces, chat history, custom agents, skills, and prompts ellam `~/.padai/padai.db` SQLite database-la save aagum.
- **Encrypted BYOK Vault:** Claude (`Anthropic`), Gemini (`Google`), OpenAI, illana local `Ollama` — unga own API keys-a **AES-256-GCM** encryption use panni local-la store pannalam.
- **Specialized Engineering Squad:** Oru single chat bot-ku badhila, built-in **4-member squad** (`Thalaivan`, `Kavi`, `Porul`, `Kaval`) task-a split panni handoff panraanga.
- **Human-in-the-Loop Safety Gates:** Agent oru file-a edit panna sonna **DiffCard** varum, command run panna sonna **TerminalCard** varum. Neenga approve panna dhaan disk-la write aagum (or `Auto` mode set pannikalam).

```mermaid
flowchart LR
    U["Developer (You)"] -->|"Prompt / @mention"| UI["PadAI Web UI (:5173 / :4173)"]
    UI -->|"POST /api/workspaces/:id/chat"| S["PadAI Local Server (:4173)"]
    S -->|"AES-256-GCM Decrypt"| V["BYOK Vault (~/.padai/.secret.key)"]
    S -->|"Squad Orchestration"| LLM["Claude / Gemini / OpenAI / Ollama"]
    LLM -->|"propose_file_edit / propose_terminal_command"| G["Approval Gates (DiffCard / TerminalCard)"]
    G -->|"Accept / Run"| FS["Local Repo FS & Terminal"]
```

> [!NOTE]
> PadAI-la API key add pannalanaalum app break aagadhu! Key illadha appo **Offline Workspace Assist** (`local-workspace-assist`) mode automatically activate aagi, repo files-a inspect panni sample terminal/diff proposals tharum.

---

## 2. Quick Start: Installation & Launch (Practice)

### Prerequisites
- **Node.js 22+** (ESM + modern built-ins)
- **pnpm** workspace package manager
- **Git** (repository clone & git status features-ku)

### Step 1: Clone & Install Dependencies

First repository-a clone panni `pnpm install` pannunga:

```powershell
git clone <your-padai-repo-url>
cd padai
pnpm install
```

### Step 2: Build & Run (Production Mode)

Production bundle build panni single port (`4173`) la run panna:

```powershell
pnpm build
pnpm start
```

Idhu `node bin/padai.mjs start` command-a run pannum. Terminal-la PadAI banner vanthadhum browser-la **`http://localhost:4173`** open pannunga.

Custom port venum na:

```powershell
node bin/padai.mjs start --port 4500
```

> [!TIP]
> Development mode-la live reload venum na `pnpm dev` run pannunga. Frontend Vite server **`http://localhost:5173`**-la run aagum, backend API/WebSocket server **`http://localhost:4173`**-la run aagum (Vite automatically `/api` and `/ws` requests-a `127.0.0.1:4173`-ku proxy pannum).

> [!WARNING]
> Windows PowerShell 5.1 use panringa na `&&` or `||` command chaining work aagadhu. Adhukku badhila semicolon (`;`) + `if ($?) { ... }` pattern use pannunga:
> ```powershell
> pnpm build; if ($?) { pnpm start }
> ```

---

## 3. BYOK Vault Setup (`/keys`)

### Theory: Unga Keys Epdi Protect Aagudhu?

Neenga UI-la add panra API key plain text-la save aagadhu:
1. Server first time run aagum podhu `~/.padai/.secret.key`-la oru **32-byte random master key** (`0o600` permission) generate pannum.
2. Ovvoru provider key-um fresh **12-byte random IV** kooda **AES-256-GCM** cipher use panni encrypt aagi `byok_keys` table-la save aagum.
3. UI-la masked key (`sk-ant••••1234`) mattum dhaan thirumbi kaatum.

Vault-la key illana, server automatic-aa environment variables check pannum:
- `ANTHROPIC_API_KEY`
- `GOOGLE_GENERATIVE_AI_API_KEY` or `GEMINI_API_KEY`
- `OPENAI_API_KEY`

### Practice: Provider Key Add Panradhu Epdi?

1. Left sidebar-la **BYOK Keys** (`/keys`) click pannunga (illana `⌘K` / `Ctrl+K` press panni `"BYOK Keys Vault"` select pannunga).
2. Unga provider card-a choose pannunga:
   - **Claude (Anthropic):** `claude-sonnet-4-20250514`, `claude-opus-4-20250514`
   - **Gemini (Google):** `gemini-2.5-pro`, `gemini-2.5-flash`
   - **OpenAI:** `gpt-4o`, `o3-mini`
   - **Local Llama (Ollama):** `llama3.2`, `qwen2.5-coder` (Default Base URL: `http://localhost:11434`)
3. API Key (Ollama-ku Base URL) enter panni **Verify & Save** click pannunga.
   - Server oru quick `"Reply with OK."` test call (max 5 tokens) panni key valid-aa-nu check pannum.
   - Ollama use panringa na, **Fetch Models** button click panni local-la installed models-a auto-load pannikalam.

<SvgDiagram
  src="/diagrams/03-byok-vault-flow.svg"
  alt="PadAI AES-256-GCM BYOK Vault matrum Offline Assist flow"
  caption="BYOK Vault encryption (~/.padai/.secret.key + AES-256-GCM) matrum $0 Offline Workspace Assist fallback"
  aspectRatio="960 / 540"
/>

---

## 4. Workspace Onboarding & Setup (`/workspace`)

### Theory: Local Folder vs Git Clone

Workspace Init page (`/workspace`) rendu vazhi-la unga project-a PadAI kooda connect pannum:
- **Open Local Folder (`mode: "local"`):** Already disk-la irukkira folder path-a browse panni select pannalam (`/api/workspaces/browse-dirs` Windows drives + directories list pannum).
- **Clone Git Repo (`mode: "clone"`):** Git URL kudutha `simple-git` repo-va clone pannum, progress WebSocket (`clone:progress`) vazhiya live-aa UI-la kaatum.

<SvgDiagram
  src="/diagrams/01-four-stage-workflow.svg"
  alt="PadAI 4-Stage Local Workspace Workflow"
  caption="4-Stage Workflow: Initialize → Scan & Squad → BYOK Vault (or Skip $0) → Command Center"
  aspectRatio="960 / 540"
/>

Once folder open aana udane PadAI automatic-aa **Dual-Mode Workspace Bootstrapper** (`POST /api/workspaces/:id/scan`) run panni `.git`, `.DS_Store`, `Thumbs.db`, `.padai`, `.gitignore`, `.aiignore` skip panni folder state check pannum, `chokidar` file watcher start pannum, and repository-ku etha maari mode choose pannum.

### Practice: Workspace Configure Panradhu

Workspace create aana aprom **Workspace Setup** (`/workspace/:id/setup`) page automatic-aa rendu mode-la onna kaatum:
- **Mode A — Existing Repository (`existing`):** Languages, frameworks, databases, test runners, package manager, and `AGENTS.md`/`CLAUDE.md` detection badges kaatum. Recommended squad (`Thalaivan`, `Kaval`, `Kavi UI`, `Porul API`, `Schema Guard`, `QA Sentinel`, `Release Ops`) rationale + skill pills-oda varum; prompt-a edit panni **Create Selected Agents & Enter Command Center** click pannalam.
- **Mode B — Greenfield Project (`greenfield`):** Empty/new workspace detect aana, project name, goal, preferred stack, and target audience ketkum. **Generate Blueprint** click panna 4 docs (`docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`, `AGENTS.md`) + starter squad generate aagum. Ovvoru file-um **DiffCard** gate-la preview aagi neenga **Approve Docs & Launch Workspace** (alladhu individual Accept/Reject) kudutha aprom dhaan disk-la write aagum.
- **Rescan Repo:** Repo-la pudhu dependencies add panna aprom **Rescan Repo** click panna tech stack & file tree refresh aagum.

> [!IMPORTANT]
> `Auto-Apply` mode set pannalum, **Terminal commands** (`TerminalCard`) eppovume user approval gate (`pending`) kooda dhaan varum — adhu automatic-aa shell-la run aagadhu!

---

## 5. Command Center Walkthrough (`/workspace/:id`)

Idhu dhaan PadAI-oda main cockpit. 3-pane layout-la Left rail (Channels + File Tree), Center (Chat Stream + Composer), and Right rail (Inspector / Terminal / File Preview) irukkum.

```mermaid
sequenceDiagram
    actor Dev as Developer
    participant UI as Command Center
    participant API as Hono + WS Server
    participant Squad as Orchestrator & Agents
    participant Repo as Workspace FS / Shell

    Dev->>UI: Prompt send panraanga (#squad-group or @Agent)
    UI->>API: POST /api/workspaces/:id/chat (202 Accepted)
    API->>Squad: selectSquadSequence() + load recent 15 channel msgs
    loop Each Agent in Sequence
        Squad-->>UI: WS agent:status (thinking / coding)
        Squad->>Repo: list_files / search_code / read_file
        Squad-->>UI: WS chat:chunk (live streaming text)
        Squad-->>UI: WS chat:message (with DiffCard / TerminalCard)
        alt More agents in squad sequence
            Squad-->>UI: WS chat:handoff (fromAgent -> toAgent)
        end
    end
    Dev->>UI: DiffCard "Accept" OR TerminalCard "Run Command"
    UI->>API: POST /artifacts/diff or /artifacts/terminal
    API->>Repo: Write file (chokidar -> fs:changed) or execAsync (30s timeout)
```

### A. Channels, `@mentions` & Multi-Turn History

- **`#squad-group` Channel:**
  - Neenga oru specific agent-a `@Kavi` or `@Porul` nu mention panna, antha agent(s) mattum reply pannuvanga.
  - Mention pannalana, prompt keywords base panni PadAI smart-aa sequence select pannum (`Thalaivan` lead pannum; UI/React keywords-ku `Kavi`, API/DB keywords-ku `Porul`, test/security keywords-ku `Kaval` — max 3 agents per turn, handoff cards kooda!).
- **Direct Agent DM Channels:** Left sidebar-la oru agent name click panna, antha agent kooda 1-on-1 isolated channel-la pesalam.
- **Multi-Turn Memory:** Ovvoru channel-um separate history maintain pannum. Orchestrator antha channel-oda latest 15 rows-la irundhu prior 12 messages-a context-aa LLM-ku anuppum. Chat stream-la **Turn Jump** controls & total **Token Usage** badge paakalam.

### B. `DiffCard` (Code Review & Approval)

Agent `propose_file_edit` tool call panna oru interactive **DiffCard** render aagum:
- **Unified / Split Toggle:** Line-by-line unified view or side-by-side Original vs Proposed view switch pannalam.
- **Line Counters:** Green `+N` / Red `-N` counts immediate-aa theriyum.
- **Copy Diff:** Oru click-la unified diff-a clipboard-ku copy pannalam.
- **Accept / Reject:** `Accept` click panna `POST /api/workspaces/:id/artifacts/diff` file-a safe-aa write pannum; `chokidar` immediate-aa `fs:changed` event anuppi File Tree-a refresh pannum.

<SvgDiagram
  src="/diagrams/04-safety-gates.svg"
  alt="PadAI DiffCard matrum TerminalCard Safety Gates"
  caption="Ask vs. Auto-Apply mode-la DiffCard matrum TerminalCard approval gates epdi work aagudhu"
  aspectRatio="960 / 560"
/>

### C. `TerminalCard` & Live Interactive Terminal

1. **TerminalCard (Permission Gate):**
   - Agent `propose_terminal_command` call panna golden **Pending Gate** card varum.
   - Command and reason check panni **Run Command** (30 seconds timeout, 512 KB output buffer) or **Skip** click pannunga.
   - Run aana aprom exit code badge (`PASS • exit 0` or red exit code) + stdout/stderr output card-laye save aagum.
2. **Live WebTerminal (`xterm.js`):**
   - Inspector panel-la Terminal tab open panna live interactive shell (`powershell.exe -NoLogo` on Windows, `$SHELL -i` or `/bin/sh` on macOS/Linux) `WS /ws/terminal?workspaceId=...` vazhiya connect aagum.

> [!NOTE]
> **[Needs Verification]** Live WebTerminal-la frontend resize frames (`{ type: 'resize' }`) server-ku poonaalum, backend `packages/server/src/services/terminal.ts` standard `node:child_process` (`spawn`) use panradhala (`node-pty` illa) resize message currently no-op-aa irukku. So terminal pane drag panni resize panna underlying shell columns/rows auto-wrap update aagadhu.

### D. Header Utility Actions (Rescan, Export Markdown, Clear Channel)

Command Center top toolbar-la moonu super useful buttons irukku:
- **Rescan (`RefreshCw` icon):** Workspace files & tech stack-a fresh-aa scan pannum (`POST /api/workspaces/:id/rescan`).
- **Export Markdown (`Download` icon):** Current channel-la irukkira ella messages-ayum `<workspace>-<channel>.md` file-aa download pannum.
- **Clear Channel (`Trash` icon):** Confirm dialog kaati current channel messages-a mattum SQLite-la irundhu clear pannum (`DELETE /api/workspaces/:id/messages?channel=...`).

---

## 6. Agents, Skills & Prompt Library

PadAI seed pannum podhe built-in engineering building blocks kooda varudhu:

| Catalog | Built-in Count | Included Defaults |
| :--- | :---: | :--- |
| **Agents** (`/agents`) | `4` | `Thalaivan` (Orchestrator), `Kavi` (Frontend), `Porul` (Backend), `Kaval` (QA & Security) |
| **Skills** (`/skills`) | `6` | `code-review`, `security-audit`, `test-authoring`, `architecture-planning`, `bug-triage`, `git-workflow` |
| **Prompts** (`/prompts`) | `9` | Architecture RFC, React Responsive, Backend Hardening, Vitest Suite, Security Scan, PR Changelog, UI/UX Principal Audit, Tech Docs Architect, Agent-Native Blueprint |

- **Agents & Prompts** pages-la built-in items-a one click-la **Duplicate** panni unga project style-ku customize pannikalam.
- **Skills** instructions Markdown format-la irukkum; workspace-la attached-aa irukkira skills automatic-aa agent system prompt-la inject aagum.
- Command Center chat composer-la Prompt Picker open panni saved prompts-a direct-aa insert pannalam!

---

## 7. Themes & Keyboard Shortcuts

### 4 Built-in Themes

Unnoda eyes-kum lighting-kum etha maari 4 curated themes irukku:

| Theme ID | Display Name | Look & Feel |
| :--- | :--- | :--- |
| `dark` | **Dark** (Deep Obsidian) | Default dark slate canvas with warm gold accents |
| `light` | **Light** (Crisp Studio) | Clean bright studio UI with amber accents |
| `abyss` | **Abyss** (Deep Trench Navy) | Deep midnight navy canvas with sky-blue accents |
| `paper` | **Paper** (Warm Editorial) | Warm cream paper canvas with editorial bronze ink |

Theme switch panna:
- Sidebar bottom theme cycle button click pannunga, illana
- **`⌘,`** / **`Ctrl+,`** press panni **Settings Modal** open pannunga, illana
- **`⌘K`** / **`Ctrl+K`** press panni `"Theme: ..."` type pannunga!

### Keyboard Shortcuts

| Shortcut (macOS) | Shortcut (Windows / Linux) | Action |
| :--- | :--- | :--- |
| `⌘K` | `Ctrl + K` | **Quick Switcher Modal** — Workspaces, pages (`/agents`, `/skills`, `/prompts`, `/keys`), themes, and settings-ku instant jump |
| `⌘,` | `Ctrl + ,` | **Application Settings Modal** — 4 themes picker, sidebar collapse toggles, compact composer mode, quick setup links |
| `Escape` | `Escape` | Active modal / Quick Switcher close pannum |

> [!TIP]
> Neenga oru project root-la `AGENTS.md` file vachirundha, PadAI orchestrator adha automatic-aa read panni (first `6000` characters) squad agents-ku project rules-aa kodukkum! Adhuve unga team-oda coding standards-a agents follow panna best shortcut.

---

> [English](../en/01-USER-GUIDE.md) | **Tanglish** | [தமிழ்](../ta/01-USER-GUIDE.md) · Previous | [Next: Developer Guide →](./02-DEVELOPER-GUIDE.md)
