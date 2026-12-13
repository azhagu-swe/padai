> **Navigation:** [English](../en/01-USER-GUIDE.md) | [Tanglish](../tanglish/01-USER-GUIDE.md) | **தமிழ்**
>
> **Chapters:** Previous: — | [Next: 02 Developer Guide](./02-DEVELOPER-GUIDE.md)

---

# PadAI (படை) — பயனர் கையேடு (User Guide)

**PadAI (படை)** என்பது உங்கள் சொந்தக் கணினியில் (Local-First) இயங்கும், **BYOK (Bring Your Own Key)** அடிப்படையிலான Multi-Agent Engineering Workspace ஆகும். உங்கள் கோட் (Code), API Keys, மற்றும் AI உரையாடல்கள் அனைத்தும் உங்கள் கட்டுப்பாட்டிலேயே பாதுகாப்பாக இருக்கும்.

---

## 1. PadAI எப்படி வேலை செய்கிறது? (Theory)

பொதுவான Cloud AI கருவிகளில் உங்கள் Source Code மற்றும் API Key ஆகியவை மூன்றாம் நபர் Server-களில் சேமிக்கப்படும். ஆனால் PadAI-இல்:

- **உங்கள் கணினியே மையம்:** Backend (`@padai/server`, Port `4173`) மற்றும் Web UI (`@padai/web`, Port `5173` in dev) இரண்டும் உங்கள் Local Machine-இல் இயங்குகின்றன.
- **SQLite & Encrypted Vault:** Workspaces, Agents, Skills, Prompts, Chat History அனைத்தும் `~/.padai/padai.db` (SQLite) கோப்பில் சேமிக்கப்படுகின்றன. API Keys மட்டும் **AES-256-GCM** முறையில் Encrypt செய்யப்பட்டு சேமிக்கப்படுகின்றன.
- **Human-in-the-Loop பாதுகாப்பு:** AI Agent நேரடியாக உங்கள் கோப்புகளை மாற்றவோ அல்லது Terminal Command-களை இயக்கவோ முடியாது (`safetyMode: 'ask'` default-ஆக இருக்கும் போது). நீங்கள் **DiffCard** மற்றும் **TerminalCard** வழியாக Approve செய்த பிறகே மாற்றங்கள் செயல்படுத்தப்படும்.

```mermaid
flowchart LR
    U["நீங்கள் (Developer)"] --> UI["PadAI Web UI (:4173 / :5173)"]
    UI -->|HTTP /api & WebSocket /ws| SRV["@padai/server (Hono + WS)"]
    SRV --> DB["SQLite (~/.padai/padai.db)"]
    SRV --> VAULT["BYOK Vault (AES-256-GCM)"]
    SRV --> FS["Local Repo & Git Workspace"]
    SRV -->|Vercel AI SDK| LLM["Claude / Gemini / OpenAI / Ollama"]
```

---

## 2. நிறுவல் மற்றும் தொடக்கம் (Installation & Quick Start — Practice)

PadAI-ஐ உங்கள் கணினியில் இயக்க **Node.js 22+** மற்றும் **pnpm** தேவை.

### Step 1: Dependencies நிறுவுதல் & Build செய்தல்

Windows PowerShell 5.1-இல் கீழே உள்ள commands-ஐ வரிசையாக இயக்கவும்:

```powershell
pnpm install
if ($?) { pnpm build }
if ($?) { pnpm start }
```

> [!TIP]
> Windows PowerShell 5.1-இல் `&&` வேலை செய்யாது. எனவே commands-ஐ `;` அல்லது `if ($?) { ... }` கொண்டு இணைப்பது சிறந்தது.

Production mode-இல் `pnpm start` (`node bin/padai.mjs start`) இயக்கியவுடன்:
- UI முகவரி: `http://localhost:4173`
- வேறு Port-இல் இயக்க: `node bin/padai.mjs start --port 4500`

### Step 2: Built-in Data-வை Seed செய்தல்

PadAI முதல் முறையாகத் தொடங்கும் போது default Skills, Agents, மற்றும் Prompts தானாகவே SQLite-இல் சேர்க்கப்படும். கைமுறையாக மீண்டும் சரிபார்க்க:

```powershell
pnpm db:seed
```

### Step 3: Development Mode-இல் இயக்குதல்

Server மற்றும் Web UI இரண்டையும் Hot-Reload உடன் இயக்க:

```powershell
pnpm dev
```

- **Web UI (Vite):** `http://localhost:5173` (இது `/api` மற்றும் `/ws` request-களை `127.0.0.1:4173`-க்கு proxy செய்யும்)
- **Server (Hono + WS):** `http://localhost:4173`

---

## 3. BYOK Keys Vault (API Key பாதுகாப்பு)

### Theory: உங்கள் Keys எப்படிப் பாதுகாக்கப்படுகின்றன?

1. நீங்கள் `/keys` பக்கத்தில் ஒரு API Key-ஐச் சேமிக்கும் போது, Server `~/.padai/.secret.key` என்ற 32-byte Master Key-ஐ (`0o600` file permission உடன்) உருவாக்கிப் பயன்படுத்துகிறது.
2. உங்கள் Key **AES-256-GCM** algorithm மூலம் encrypt செய்யப்பட்டு `{ v: 1, iv, tag, data }` வடிவத்தில் `byok_keys` table-இல் சேமிக்கப்படுகிறது.
3. UI-இல் முழு Key ஒருபோதும் காட்டப்படாது; masked வடிவத்தில் மட்டுமே (`sk-ant••••1234`) தெரியும்.
4. ஒருவேளை Vault-இல் Key இல்லையென்றால், Server environment variables-ஐ (`ANTHROPIC_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY` அல்லது `GEMINI_API_KEY`, `OPENAI_API_KEY`) fallback-ஆகப் பயன்படுத்தும்.
5. **Offline Workspace Assist:** எந்த Key-உம் இல்லாத நிலையிலும் PadAI முடங்கிவிடாது! Repo-வைப் படித்து file list, sample `DiffCard`, மற்றும் `TerminalCard` பரிந்துரைகளை offline-இல் தரும்.

### Practice: Provider அமைப்பது எப்படி?

1. இடது sidebar-இல் உள்ள **BYOK Keys Vault** (`/keys`) பகுதிக்குச் செல்லவும் (அல்லது `⌘K` அழுத்தி `BYOK Keys Vault` தேர்வு செய்யவும்).
2. கீழே உள்ள 4 Provider-களில் ஒன்றைத் தேர்ந்தெடுக்கவும்:

| Provider | Label | Default Model | கிடைக்கும் Models |
| :--- | :--- | :--- | :--- |
| `anthropic` | Claude (Anthropic) | `claude-sonnet-4-20250514` | `claude-sonnet-4-20250514`, `claude-opus-4-20250514` |
| `google` | Gemini (Google) | `gemini-2.5-pro` | `gemini-2.5-pro`, `gemini-2.5-flash` |
| `openai` | OpenAI | `gpt-4o` | `gpt-4o`, `o3-mini` |
| `ollama` | Local Llama (Ollama) | `llama3.2` | `llama3.2`, `qwen2.5-coder` (Base URL: `http://localhost:11434`) |

3. API Key (அல்லது Ollama Base URL) உள்ளிட்டு **Verify & Save** click செய்யவும்.

<SvgDiagram
  src="/diagrams/03-byok-vault-flow.svg"
  alt="PadAI AES-256-GCM BYOK Vault மற்றும் Offline Assist ஓட்டம்"
  caption="AES-256-GCM BYOK Vault (~/.padai/.secret.key) மற்றும் $0 Offline Workspace Assist மாற்று வழி"
  aspectRatio="960 / 540"
/>

---

## 4. Workspace உருவாக்குதல் மற்றும் Rescan

### Theory

ஒவ்வொரு Git repository அல்லது Project folder-உம் PadAI-இல் ஒரு **Workspace** ஆகும். Workspace இணைக்கப்படும் போது `scanRepository` உங்கள் project-இன் tech stack-ஐ (`TypeScript`, `React`, `Node.js` போன்றவை) தானாகவே கண்டறியும்.

### Practice: புதிய Workspace இணைப்பது எப்படி?

1. **Workspace Initialize** (`/workspace`) பக்கத்தைத் திறக்கவும்.
2. இரண்டு வழிகளில் ஒன்றைத் தேர்ந்தெடுக்கலாம்:
   - **Local Folder (`local`):** **Browse Directories** மூலம் கணினியில் உள்ள folder-ஐத் தேர்வு செய்யவும்.
   - **Git Clone (`clone`):** Git URL மற்றும் Target path கொடுத்தால், `clone:progress`, `clone:done`, `clone:error` events மூலம் live progress உடன் clone செய்யப்படும்.
3. Workspace உருவாக்கப்பட்டதும் `/workspace/:id/setup` (**Dual-Mode Workspace Bootstrapper**, `POST /api/workspaces/:id/scan`) கோப்புகளைப் பகுப்பாய்வு செய்து இரண்டு முறைகளில் ஒன்றைத் தானாகக் காட்டும்:
   - **Mode A — Existing Repository (`existing`):** Languages, frameworks, databases, test runners, package manager, மற்றும் `AGENTS.md`/`CLAUDE.md` ஆகியவற்றைக் கண்டறிந்து, rationale மற்றும் skills உடன் பரிந்துரைக்கப்பட்ட specialists (`Thalaivan`, `Kaval`, `Kavi UI`, `Porul API`, `Schema Guard`, `QA Sentinel`, `Release Ops`) பட்டியலைக் காட்டும். Prompt-களைத் திருத்தி **Create Selected Agents & Enter Command Center** அழுத்தலாம்.
   - **Mode B — Greenfield Project (`greenfield`):** `.git`, `.DS_Store`, `Thumbs.db`, `.padai` தவிர பிற source/manifest கோப்புகள் இல்லையெனில், project goal மற்றும் விருப்பமான stack தகவல்களைப் பெற்று 4 அடிப்படை ஆவணங்கள் (`docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`, `AGENTS.md`) மற்றும் starter squad-ஐ உருவாக்கும். இவை **DiffCard** gate வழியாக நீங்கள் அங்கீகரித்த பிறகே disk-இல் எழுதப்படும்.

### Workspace Rescan

உங்கள் project-இல் புதிய packages அல்லது files சேர்த்த பிறகு tech stack மற்றும் file tree-ஐப் புதுப்பிக்க, Command Center-இல் உள்ள **Rescan** button-ஐ click செய்யவும் (`POST /api/workspaces/:id/rescan`).

<SvgDiagram
  src="/diagrams/01-four-stage-workflow.svg"
  alt="PadAI 4-நிலை Workspace செயல்முறை வரைபடம்"
  caption="4-நிலை செயல்முறை: Initialize → Scan & Squad → BYOK Vault (அல்லது Skip) → Command Center"
  aspectRatio="960 / 540"
/>

---

## 5. Multi-Agent Squad, Channels & Routing

### Theory: யார் இந்த படை (Squad)?

PadAI-இல் 4 built-in AI Agents உள்ளனர். ஒவ்வொருவருக்கும் தனித்துவமான பங்கு (Role) உண்டு:

| Agent | Role | பொறுப்பு |
| :--- | :--- | :--- |
| **Thalaivan** | Orchestrator / Architect | திட்டமிடல், architecture வடிவமைப்பு, மற்ற agents-க்குப் பணி பிரித்தல் |
| **Kavi** | Frontend Specialist | React, CSS, Tailwind, UI/UX components, responsive design |
| **Porul** | Backend Specialist | API routes, SQLite/Drizzle schema, auth, WebSockets |
| **Kaval** | QA & Security Specialist | Tests (`vitest`), bug triage, security audit, code review |

இவர்களுடன் **6 built-in Skills** (`code-review`, `security-audit`, `test-authoring`, `architecture-planning`, `bug-triage`, `git-workflow`) மற்றும் **9 built-in Prompt Templates** (`/prompts`) இணைக்கப்பட்டுள்ளன.

```mermaid
sequenceDiagram
    participant U as User
    participant O as Orchestrator
    participant T as Thalaivan
    participant K as Kavi / Porul / Kaval

    U->>O: Prompt அனுப்புதல் (#squad-group)
    O->>T: 1. முதலில் Thalaivan ஆய்வு செய்கிறார்
    T-->>O: Response + Context
    O->>K: 2. Handoff (chat:handoff) -> Specialist Agent
    K-->>U: Streaming chunks + DiffCard / TerminalCard
```

### Practice: Channels & `@mention` பயன்படுத்துதல்

- **`#squad-group` Channel:** உங்கள் prompt-இல் உள்ள keywords-ஐப் பொறுத்து (எ.கா: `react`/`css` என்றால் Kavi, `api`/`sqlite` என்றால் Porul, `test`/`security` என்றால் Kaval) Orchestrator தானாகவே 1 முதல் 3 agents-ஐ வரிசையாகத் தேர்வு செய்து **Handoff** முறையில் இயக்கும்.
- **Direct Agent Channel (`@agent`):** இடது workspace rail-இல் ஒரு குறிப்பிட்ட Agent-ஐத் தேர்வு செய்தால், அந்த Agent மட்டும் நேரடியாகப் பதிலளிப்பார்.
- **Explicit `@mention`:** `#squad-group`-இல் `@Porul check database indexes` என்று குறிப்பிட்டுக் கேட்டால், `Porul` மட்டுமே பதிலளிப்பார்.

---

## 6. Agent Tools & Multi-Turn History

### Theory: Agents என்னென்ன Tools பயன்படுத்துகின்றன?

உரையாடலின் போது Agents (`maxSteps: 6` வரை) உங்கள் codebase-ஐ ஆராய 5 கருவிகளைப் பயன்படுத்துகின்றன:
1. `list_files` — Project file tree-ஐப் பார்க்கிறது (depth 3 வரை).
2. `search_code` — Codebase முழுவதும் case-insensitive text search செய்கிறது (அதிகபட்சம் 40 matches).
3. `read_file` — பாதுகாப்பான `resolveSafeWorkspacePath` வழியாக குறிப்பிட்ட கோப்பைப் படிக்கிறது.
4. `propose_file_edit` — புதிய கோப்பை உருவாக்கவோ மாற்றவோ **DiffCard** உருவாக்குகிறது.
5. `propose_terminal_command` — Command இயக்க அனுமதி கேட்கும் **TerminalCard** உருவாக்குகிறது.

### Multi-Turn History

- **Backend Context:** ஒவ்வொரு channel-இலும் உள்ள சமீபத்திய 15 messages-இலிருந்து, கடைசி **12 prior turns** (ஒவ்வொன்றும் 4000 characters வரை) அடுத்த turn-க்குக் context-ஆக அனுப்பப்படும். இதனால் Agent உங்கள் முந்தைய கேள்விகளை நினைவில் வைத்திருக்கும்.
- **UI Turn Navigation:** வலது பக்க **Inspector Panel**-இல் உள்ள **Turn History** selector மூலம் பழைய Agent பதில்களுக்கு நேரடியாகத் தாவிச் செல்லலாம் (அந்த message தங்க நிறத்தில் highlight ஆகும்).

---

## 7. DiffCard & TerminalCard (Human-in-the-Loop Gates)

### Safety Mode (`ask` vs `auto`)

- **`ask` Mode (பரிந்துரைக்கப்பட்டது):** Agent பரிந்துரைக்கும் file edits மற்றும் terminal commands உடனே இயங்காது. நீங்கள் சரிபார்த்து அனுமதி அளிக்க வேண்டும்.
- **`auto` Mode:** `propose_file_edit` மாற்றங்கள் உடனடியாக disk-இல் எழுதப்படும் (`status: 'accepted'`). ஆனால் terminal commands எப்போதும் `pending` நிலையிலேயே இருக்கும்.

### DiffCard பயன்படுத்துவது எப்படி?

- **Unified / Split View:** மாற்றங்களை ஒரே வரிசையாகவோ (`Unified`) அல்லது பழையது-புதியது எனப் பக்கவாட்டிலோ (`Split`) ஒப்பிட்டுப் பார்க்கலாம்.
- **Line Counts & Copy:** எத்தனை வரிகள் சேர்க்கப்பட்டன (`+added`) மற்றும் நீக்கப்பட்டன (`-removed`) என்பதைப் பார்த்து, முழு diff-ஐயும் Copy செய்யலாம்.
- **Accept / Reject:** **Accept** click செய்தால் மட்டுமே கோப்பு disk-இல் எழுதப்படும் (`chokidar` file tree-ஐ தானாகப் புதுப்பிக்கும்).

### TerminalCard பயன்படுத்துவது எப்படி?

- Agent ஒரு command-ஐப் பரிந்துரைக்கும் போது `Pending Gate` badge உடன் **TerminalCard** தோன்றும்.
- **Run** click செய்தால் workspace root folder-இல் command இயங்கும் (`30 seconds` timeout, `512 KB` buffer). முடிந்ததும் exit code (`PASS • exit 0`) மற்றும் output காட்டப்படும்.
- வேண்டாம் என்றால் **Skip** click செய்யலாம்.

<SvgDiagram
  src="/diagrams/04-safety-gates.svg"
  alt="PadAI DiffCard மற்றும் TerminalCard பாதுகாப்பு கேட்கள்"
  caption="Ask மற்றும் Auto-Apply முறைகளில் DiffCard / TerminalCard அனுமதி கேட்கள் செயல்படும் விதம்"
  aspectRatio="960 / 560"
/>

---

## 8. Live Terminal, Clear Chat & Export Markdown

- **Live Interactive Terminal:** வலது Inspector Panel-இல் உள்ள Terminal tab (`WebTerminal`) வழியாக `WebSocket /ws/terminal` இணைப்பு மூலம் நேரடி shell கிடைக்கும் (Windows-இல் `powershell.exe -NoLogo`, Linux/macOS-இல் `$SHELL -i`).
- **Clear Channel History:** உரையாடலைப் புதிதாகத் தொடங்க, channel header-இல் உள்ள Clear button மூலம் அந்த channel-இன் messages-ஐ மட்டும் SQLite-இலிருந்து நீக்கலாம் (`DELETE /api/workspaces/:id/messages?channel=...`).
- **Export Markdown:** முக்கியமான architecture விவாதங்கள் அல்லது code review குறிப்புகளைச் சேமிக்க, **Export Markdown** click செய்தால் `<workspace>-<channel>.md` கோப்பாக download ஆகும்.

---

## 9. UI Themes & Keyboard Shortcuts

### 4 Built-in Themes

உங்கள் கண்களுக்கு ஏற்ற theme-ஐ header switcher, Quick Switcher (`⌘K`), அல்லது Settings Modal (`⌘,`) வழியாக மாற்றலாம்:

| Theme ID | பெயர் | பாணி |
| :--- | :--- | :--- |
| `dark` | **Dark** (Deep Obsidian) | இரவு நேர coding-க்கான ஆழ்ந்த இருண்ட பின்னணி + Gold accent |
| `light` | **Light** (Crisp Studio) | பகல் நேரப் பயன்பாட்டிற்கான தெளிவான வெள்ளைப் பின்னணி |
| `abyss` | **Abyss** (Deep Trench Navy) | ஆழ்கடல் நீலப் பின்னணி + Sky Blue accent |
| `paper` | **Paper** (Warm Editorial) | காகிதத் தோற்றம் கொண்ட மென்மையான cream பின்னணி |

### Keyboard Shortcuts

- **`⌘K` (macOS) / `Ctrl+K` (Windows/Linux):** **Quick Switcher Modal** — பக்கங்களுக்குத் தாவவும் (`/workspace`, `/agents`, `/skills`, `/prompts`, `/keys`, `/docs`), Workspace திறக்கவும், Theme மாற்றவும் உதவும்.
- **`⌘,` (macOS) / `Ctrl+,` (Windows/Linux):** **Application Settings Modal** — Theme, sidebar collapse, மற்றும் composer layout ஆகியவற்றை மாற்ற உதவும்.

---

## 10. [Needs Verification] குறிப்புகள்

> [!NOTE]
> தற்போதைய codebase ஆய்வின் அடிப்படையில் கீழ்க்காணும் வரம்புகள் உள்ளன — இவை எதிர்காலப் பதிப்புகளில் மேம்படுத்தப்படலாம் `[Needs Verification]`:
> - **Terminal Resize:** `WebSocket /ws/terminal` வழியாக அனுப்பப்படும் `resize` events தற்போது server-இல் no-op ஆக உள்ளன (`node-pty` பயன்படுத்தப்படவில்லை; `child_process.spawn` பயன்படுத்தப்படுகிறது).
> - **MCP Support:** `@modelcontextprotocol/sdk` dependency சேர்க்கப்பட்டுள்ளது, ஆனால் இன்னும் runtime-இல் இணைக்கப்படவில்லை.
> - **CI / Docker:** Repository-இல் `.github/workflows` அல்லது `Dockerfile` இன்னும் சேர்க்கப்படவில்லை.
