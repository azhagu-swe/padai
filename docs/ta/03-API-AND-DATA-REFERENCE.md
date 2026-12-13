> **Navigation:** [English](../en/03-API-AND-DATA-REFERENCE.md) | [Tanglish](../tanglish/03-API-AND-DATA-REFERENCE.md) | **தமிழ்**
>
> **Chapters:** [Previous: 02 Developer Guide](./02-DEVELOPER-GUIDE.md) | [Next: 04 Contributing & Troubleshooting](./04-CONTRIBUTING-AND-TROUBLESHOOTING.md)

---

# PadAI (படை) — API & தரவுக் குறிப்பு (API & Data Reference)

இந்த ஆவணம் PadAI-இன் SQLite tables, built-in seed data, REST endpoints, WebSocket events, Artifact schemas, மற்றும் Environment variables பற்றிய முழுமையான technical reference ஆகும்.

---

## 1. SQLite Database Schema (Theory)

அனைத்து தரவும் `~/.padai/padai.db` (அல்லது `PADAI_DB_PATH`) SQLite database-இல் சேமிக்கப்படுகிறது. Schema வரையறை `packages/server/src/db/schema.ts` மற்றும் `packages/server/src/db/index.ts` ஆகிய இரண்டிலும் உள்ளது.

| Table | Primary Key | Unique / Index | JSON Text Columns | முக்கியத் தகவல்கள் |
| :--- | :--- | :--- | :--- | :--- |
| `skills` | `id` | `slug` (UNIQUE) | `trigger_patterns`, `allowed_tools` | `instructions_md`, `is_builtin` |
| `agents` | `id` | `workspace_id` FK → `workspaces.id` (`ON DELETE CASCADE`) | `skill_ids` | `role_title`, `system_prompt`, `is_auto_generated`, `rationale` |
| `byok_keys` | `id` | `provider` (UNIQUE) | — | `encrypted_secret` (AES-256-GCM JSON), `base_url`, `verified` |
| `workspaces` | `id` | `root_path` (UNIQUE) | `tech_stack`, `squad_agent_ids`, `squad_skill_ids`, `agent_model_overrides`, `repo_profile_json` | `safety_mode` (`ask`\|`auto`), `stage`, `mode`, `bootstrapped_at`, `last_opened_at` |
| `messages` | `id` | `idx_messages_ws_channel` (`workspace_id`, `channel`, `created_at`) | `artifacts`, `token_usage` | `sender_type` (`user`\|`agent`\|`system`\|`handoff`), `agent_id` |
| `prompts` | `id` | `slug` (UNIQUE) | `tags` | `category`, `content`, `is_builtin` |

```mermaid
erDiagram
    WORKSPACES ||--o{ MESSAGES : "has channel messages"
    WORKSPACES {
        text id PK
        text name
        text root_path UK
        text safety_mode
        text mode
        text repo_profile_json
        integer bootstrapped_at
        text squad_agent_ids
        text squad_skill_ids
    }
    MESSAGES {
        text id PK
        text workspace_id FK
        text channel
        text sender_type
        text artifacts
        text token_usage
        integer created_at
    }
    AGENTS {
        text id PK
        text name
        text workspace_id FK
        integer is_auto_generated
        text rationale
        text default_provider
        text default_model
        text skill_ids
    }
    SKILLS {
        text id PK
        text slug UK
        text trigger_patterns
        text allowed_tools
    }
    BYOK_KEYS {
        text id PK
        text provider UK
        text encrypted_secret
        integer verified
    }
    PROMPTS {
        text id PK
        text slug UK
        text category
        text tags
    }
```

### Built-in Seed Counts (`packages/server/src/db/seed.ts`)

- **Skills (6):** `codebase-architect`, `fullstack-feature-builder`, `unit-integration-tester`, `security-lint-auditor`, `git-pr-release-specialist`, `docker-cicd-engineer`
- **Agents (4):** `Thalaivan` (orchestrator), `Kavi` (frontend), `Porul` (backend), `Kaval` (QA/security)
- **Prompts (9):** `prompt-arch-rfc`, `prompt-react-responsive`, `prompt-backend-hardening`, `prompt-vitest-suite`, `prompt-security-scan`, `prompt-pr-changelog`, `prompt-uiux-principal-audit`, `prompt-tech-docs-architect`, `prompt-agent-native-blueprint`

---

## 2. REST API Endpoints

அனைத்து API routes-உம் `/api` prefix உடன் `packages/server/src/app.ts`-இல் mount செய்யப்பட்டுள்ளன.

### 2.1 Health & Docs

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Server நிலை: `{ ok: true, name: 'PadAI', version: '1.0.0', timestamp }` |
| `GET` | `/api/docs` | கிடைக்கும் languages (`en`, `tanglish`, `ta`) மற்றும் 4 chapters பட்டியல் |
| `GET` | `/api/docs/:lang/:slug` | குறிப்பிட்ட Markdown ஆவணம், headings TOC, மற்றும் reading time |

### 2.2 Skills (`/api/skills`)

| Method | Endpoint | Body / Query | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/skills?q=` | `q` (optional filter) | அனைத்து skills பட்டியல் |
| `POST` | `/api/skills` | `{ name, description, triggerPatterns, allowedTools, instructionsMd }` | புதிய skill உருவாக்கம் |
| `PUT` | `/api/skills/:id` | Partial skill fields | Skill புதுப்பித்தல் |
| `DELETE` | `/api/skills/:id` | — | Skill நீக்குதல் |

### 2.3 Agents (`/api/agents`)

| Method | Endpoint | Body / Query | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/agents?q=&workspaceId=` | `q`, `workspaceId`, `includeWorkspace` | Global agents அல்லது workspace-scoped + global agents பட்டியல் |
| `POST` | `/api/agents` | `{ name, roleTitle, avatarColor, systemPrompt, defaultProvider, defaultModel, skillIds }` | புதிய agent உருவாக்கம் |
| `POST` | `/api/agents/:id/duplicate` | — | Agent-ஐ நகலெடுத்தல் (Clone) |
| `PUT` | `/api/agents/:id` | Partial agent fields | Agent புதுப்பித்தல் |
| `DELETE` | `/api/agents/:id` | — | Agent நீக்குதல் |

### 2.4 Prompts (`/api/prompts`)

| Method | Endpoint | Body / Query | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/prompts?q=&category=` | `q`, `category` | Prompts பட்டியல் & filter |
| `POST` | `/api/prompts` | `{ title, category, description, content, tags }` | புதிய prompt உருவாக்கம் |
| `POST` | `/api/prompts/:id/duplicate` | — | Prompt-ஐ நகலெடுத்தல் |
| `PUT` | `/api/prompts/:id` | Partial prompt fields | Prompt புதுப்பித்தல் |
| `DELETE` | `/api/prompts/:id` | — | Prompt நீக்குதல் |

### 2.5 BYOK Vault (`/api/byok`)

| Method | Endpoint | Body / Query | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/byok` | — | Providers நிலை, masked keys, `anyReady` flag |
| `GET` | `/api/byok/ollama/models?baseUrl=` | `baseUrl` | Local Ollama-இல் உள்ள models பட்டியல் |
| `POST` | `/api/byok/verify` | `{ provider, apiKey, baseUrl?, defaultModel, skipRemoteCheck? }` | Key-ஐ verify செய்து AES-256-GCM encrypt-உடன் சேமித்தல் |
| `DELETE` | `/api/byok/:provider` | — | Vault-இலிருந்து provider key நீக்குதல் |

### 2.6 Workspaces, Chat & Artifacts (`/api/workspaces`)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/workspaces` | இணைக்கப்பட்ட workspaces பட்டியல் (`lastOpenedAt` வரிசையில்) |
| `GET` | `/api/workspaces/browse-dirs?path=` | Local கணினி folders-ஐ browse செய்தல் |
| `POST` | `/api/workspaces/init` | Workspace தொடக்கம் (`mode: 'local' \| 'clone'`) |
| `GET` | `/api/workspaces/:id` | Workspace விவரம் + repository scan முடிவு |
| `POST` | `/api/workspaces/:id/scan` | Workspace scan இயக்கி `{ profile: RepoProfile, suggestedAgents, workspace }` தருதல் |
| `POST` | `/api/workspaces/:id/rescan` | `scanRepository` மீண்டும் இயக்கி `techStack` புதுப்பித்தல் |
| `POST` | `/api/workspaces/:id/bootstrap/agents` | தேர்ந்தெடுத்த `SuggestedAgent[]`-ஐ `workspace_id` உடன் உருவாக்கி skills இணைத்தல் (`201`) |
| `POST` | `/api/workspaces/:id/bootstrap/greenfield` | `{ projectName, projectGoal, preferredStack?, targetUsers? }` → `GreenfieldDocBundle` (disk write இல்லை) |
| `POST` | `/api/workspaces/:id/files/apply` | அங்கீகரிக்கப்பட்ட கோப்புகளை `resolveSafeWorkspacePath` பாதுகாப்புடன் disk-இல் எழுதுதல் |
| `PUT` | `/api/workspaces/:id/squad` | `squadAgentIds`, `squadSkillIds`, `agentModelOverrides`, `safetyMode`, `stage` மாற்றம் |
| `GET` | `/api/workspaces/:id/files` | File tree மற்றும் current Git branch |
| `GET` | `/api/workspaces/:id/file?path=` | குறிப்பிட்ட கோப்பின் உள்ளடக்கம் (`resolveSafeWorkspacePath` மூலம்) |
| `GET` | `/api/workspaces/:id/messages?channel=` | Channel உரையாடல் வரலாறு (`createdAt` ascending) |
| `DELETE` | `/api/workspaces/:id/messages?channel=` | குறிப்பிட்ட channel (அல்லது அனைத்து) messages நீக்குதல் |
| `POST` | `/api/workspaces/:id/chat` | Prompt அனுப்புதல் — **HTTP `202`** உடனே திரும்பும், பதில் WS வழியாக வரும் |
| `POST` | `/api/workspaces/:id/artifacts/diff` | `{ messageId, artifactId, action: 'accept' \| 'reject' }` |
| `POST` | `/api/workspaces/:id/artifacts/terminal` | `{ messageId, artifactId, action: 'run' \| 'skip' }` |
| `DELETE` | `/api/workspaces/:id` | Workspace entry, workspace-scoped agents, மற்றும் chat history நீக்குதல் (Disk கோப்புகள் நீக்கப்படாது) |

### Practice: API-ஐப் பரிசோதித்தல் (PowerShell Examples)

```powershell
# 1. Server health check
Invoke-RestMethod -Uri "http://localhost:4173/api/health"

# 2. BYOK Vault status பார்த்தல்
Invoke-RestMethod -Uri "http://localhost:4173/api/byok"

# 3. Chat prompt அனுப்புதல் (HTTP 202 Accepted)
$body = @{ channel = "squad-group"; prompt = "@Porul inspect health endpoint" } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri "http://localhost:4173/api/workspaces/<WS_ID>/chat" -ContentType "application/json" -Body $body
```

---

## 3. WebSocket Contracts

### 3.1 Event Stream (`/ws?workspaceId=...`)

`packages/server/src/services/ws-hub.ts` வழியாக நிகழ்நேர (Real-time) events அனுப்பப்படுகின்றன.

- **Client -> Server:** `{ "type": "subscribe", "workspaceId": "<id>" }`
- **Server -> Client (`WsServerEvent`):**

| Event `type` | Payload Fields | எப்போது வரும்? |
| :--- | :--- | :--- |
| `agent:status` | `workspaceId, agentId, agentName, status ('idle' \| 'thinking' \| 'coding')` | Agent சிந்திக்க அல்லது code எழுதத் தொடங்கும் போது |
| `chat:chunk` | `workspaceId, channel, messageId, agentId, agentName, agentColor, delta` | LLM streaming token வரும் போது |
| `chat:message` | `workspaceId, channel, message` | முழுமையான message & artifacts SQLite-இல் சேமிக்கப்பட்டதும் |
| `chat:handoff` | `workspaceId, channel, fromAgent, toAgent, reason` | ஒரு Agent-இலிருந்து அடுத்த Agent-க்குப் பணி மாறும் போது |
| `fs:changed` | `workspaceId, event, path` | `chokidar` file மாற்றத்தைக் கண்டறியும் போது |
| `clone:progress` | `cloneId, stage, progress, message` | `git clone` நடந்துகொண்டிருக்கும் போது |
| `clone:done` | `cloneId, workspaceId` | `git clone` வெற்றிகரமாக முடிந்ததும் |
| `clone:error` | `cloneId, error` | `git clone` தோல்வியடைந்தால் |

```mermaid
sequenceDiagram
    participant C as Web Client
    participant WS as WS Hub (/ws)
    participant O as Orchestrator

    C->>WS: { type: "subscribe", workspaceId: "ws-1" }
    O->>WS: agent:status (thinking)
    O->>WS: chat:chunk (delta tokens...)
    O->>WS: agent:status (coding)
    O->>WS: chat:message (persisted message + DiffArtifact)
    O->>WS: agent:status (idle)
```

### 3.2 Interactive Terminal Stream (`/ws/terminal?workspaceId=...`)

- **Client -> Server:**
  - JSON `{ "type": "input", "data": "git status\r" }` (அல்லது raw text)
  - JSON `{ "type": "resize" }`
- **Server -> Client:** UTF-8 terminal output chunks (ANSI color codes உடன்).

---

## 4. Artifact Contracts (`MessageArtifact`)

<SvgDiagram
  src="/diagrams/04-safety-gates.svg"
  alt="PadAI DiffArtifact மற்றும் TerminalArtifact பாதுகாப்பு கேட் ஒப்பந்தம்"
  caption="propose_file_edit (DiffArtifact) மற்றும் propose_terminal_command (TerminalArtifact) ask/auto பாதுகாப்பு வழிகள்"
  aspectRatio="960 / 560"
/>

`packages/server/src/services/orchestrator.ts` மற்றும் `packages/web/src/types/padai.ts` ஆகிய இரண்டிலும் கீழ்க்காணும் types ஒரே மாதிரியாகப் பராமரிக்கப்படுகின்றன:

### `DiffArtifact`
```json
{
  "kind": "diff",
  "id": "uuid",
  "filePath": "src/example.ts",
  "summary": "Add validation helper",
  "oldContent": "...",
  "newContent": "...",
  "status": "pending"
}
```
(`status`: `'pending' | 'accepted' | 'rejected'`)

### `TerminalArtifact`
```json
{
  "kind": "terminal",
  "id": "uuid",
  "command": "pnpm --filter @padai/server test",
  "reason": "Verify API endpoints pass",
  "status": "pending",
  "output": "...",
  "exitCode": 0
}
```
(`status`: `'pending' | 'ran' | 'skipped'`)

### Stage 2 Bootstrapper Contracts (`RepoProfile`, `SuggestedAgent`, `GreenfieldDocBundle`)

```ts
export type WorkspaceMode = 'unscanned' | 'existing' | 'greenfield';

export interface RepoProfile {
  mode: 'existing' | 'greenfield';
  languages: string[];
  frameworks: string[];
  databases: string[];
  testRunners: string[];
  packageManager: 'pnpm' | 'npm' | 'yarn' | 'bun' | 'cargo' | 'pip' | 'go' | 'unknown';
  hasExistingAgentDocs: boolean;
  detectedFiles: string[];
}

export interface SuggestedAgent {
  slug: string;
  name: string;
  role: string;
  rationale: string;
  systemPrompt: string;
  recommendedSkillSlugs: string[];
  selectedByDefault: boolean;
}

export interface GreenfieldDocBundle {
  files: Array<{ path: string; content: string; summary: string }>;
  suggestedAgents: SuggestedAgent[];
}
```

---

## 5. Environment Variables (`process.env.*`)

> [!NOTE]
> Repository-இல் `.env.example` கோப்பு இல்லை. கீழே உள்ள பட்டியல் codebase-இலிருந்து நேரடியாகத் தொகுக்கப்பட்டது `[Needs Verification]`.

| Variable | தேவை | Default / செயல்பாடு | பயன்படுத்தப்படும் இடம் |
| :--- | :---: | :--- | :--- |
| `PORT` | விருப்பம் | `4173` | `bin/padai.mjs`, `packages/server/src/index.ts` |
| `NODE_ENV` | விருப்பம் | `'production'` எனில் static UI serve ஆகும் | `packages/server/src/app.ts` |
| `PADAI_WEB_DIST` | விருப்பம் | `bin/padai.mjs` மூலம் `packages/web/dist`-க்கு set ஆகும் | `bin/padai.mjs`, `packages/server/src/app.ts` |
| `PADAI_HOME` | விருப்பம் | `~/.padai` (`padai.db` & `.secret.key` இடம்) | `packages/server/src/db/index.ts`, `crypto.ts` |
| `PADAI_DB_PATH` | விருப்பம் | `<PADAI_HOME>/padai.db` (Tests-இல் override செய்யவும்) | `packages/server/src/db/index.ts` |
| `ANTHROPIC_API_KEY` | விருப்பம் | Vault-இல் இல்லாவிட்டால் Anthropic fallback key | `packages/server/src/services/ai-providers.ts` |
| `GOOGLE_GENERATIVE_AI_API_KEY` / `GEMINI_API_KEY` | விருப்பம் | Vault-இல் இல்லாவிட்டால் Google Gemini fallback key | `packages/server/src/services/ai-providers.ts` |
| `OPENAI_API_KEY` | விருப்பம் | Vault-இல் இல்லாவிட்டால் OpenAI fallback key | `packages/server/src/services/ai-providers.ts` |
| `SHELL` | விருப்பம் | `/bin/sh` (non-Windows OS-களில் மட்டும்; Windows-இல் `powershell.exe -NoLogo`) | `packages/server/src/services/terminal.ts` |
