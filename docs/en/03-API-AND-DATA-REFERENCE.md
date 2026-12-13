# 03. API & Data Reference

> **Language:** **English** | [Tanglish](../tanglish/03-API-AND-DATA-REFERENCE.md) | [தமிழ்](../ta/03-API-AND-DATA-REFERENCE.md)
> **Navigation:** [← Previous: Developer Guide](02-DEVELOPER-GUIDE.md) | [Next: Contributing & Troubleshooting →](04-CONTRIBUTING-AND-TROUBLESHOOTING.md)

Complete contract reference for PadAI's SQLite schema, REST HTTP endpoints, WebSocket streams, and artifact payloads. All server endpoints live under `@padai/server` (`packages/server/src/app.ts`) and are mirrored in `packages/web/src/types/padai.ts` and `packages/web/src/lib/api.ts`.

---

## 1. SQLite Schema & Entity Relationships

### Theory
PadAI stores all persistent state in a single SQLite database (`~/.padai/padai.db`, overridable via `PADAI_HOME` or `PADAI_DB_PATH`) with `journal_mode = WAL` and `foreign_keys = ON`. JSON array/object columns are stored as `TEXT` and hydrated in route handlers.

```mermaid
erDiagram
  workspaces {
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
    text mode
    text repo_profile_json
    integer bootstrapped_at
    integer last_opened_at
    integer created_at
  }
  messages {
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
  agents {
    text id PK
    text name
    text role_title
    text avatar_color
    text system_prompt
    text default_provider
    text default_model
    text skill_ids
    text workspace_id FK
    integer is_auto_generated
    text rationale
    integer is_builtin
    integer created_at
    integer updated_at
  }
  skills {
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
  prompts {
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
  byok_keys {
    text id PK
    text provider UK
    text encrypted_secret
    text base_url
    text default_model
    integer verified
    integer updated_at
  }

  workspaces ||--o{ messages : "has channel history"
  agents }o--o{ skills : "references skill_ids"
  workspaces }o--o{ agents : "assigns squad_agent_ids"
  workspaces }o--o{ skills : "enables squad_skill_ids"
```

### Practice
Inspect or seed the SQLite database safely:

```powershell
pnpm db:seed
# Or run via compiled CLI:
node bin/padai.mjs seed
```

| Table | Primary Key | Unique / Index | JSON Text Columns | Source Definition |
| :--- | :--- | :--- | :--- | :--- |
| `skills` | `id` | `slug` (`UNIQUE`) | `trigger_patterns`, `allowed_tools` | `packages/server/src/db/schema.ts:3` |
| `agents` | `id` | `workspace_id` FK → `workspaces.id` (`ON DELETE CASCADE`) | `skill_ids` | `packages/server/src/db/schema.ts:16` |
| `byok_keys` | `id` | `provider` (`UNIQUE`) | — (`encrypted_secret` AES-256-GCM JSON) | `packages/server/src/db/schema.ts:33` |
| `workspaces` | `id` | `root_path` (`UNIQUE`) | `tech_stack`, `squad_agent_ids`, `squad_skill_ids`, `agent_model_overrides`, `repo_profile_json` | `packages/server/src/db/schema.ts:43` |
| `messages` | `id` | `idx_messages_ws_channel(workspace_id, channel, created_at)` | `artifacts`, `token_usage` | `packages/server/src/db/schema.ts:55` |
| `prompts` | `id` | `slug` (`UNIQUE`) | `tags` | `packages/server/src/db/schema.ts:69` |

> [!NOTE]
> `messages.workspace_id` and `agents.skill_ids` are logical/JSON references rather than enforced SQL foreign keys, so clearing messages or customizing skills stays flexible.

---

## 2. REST API Endpoints

### Health & Documentation

| Method & Path | Query / Body | Response (`200`) | Source |
| :--- | :--- | :--- | :--- |
| `GET /api/health` | — | `{ ok: true, name: 'PadAI', version: '1.0.0', timestamp }` | `app.ts:32` |
| `GET /api/docs` | `?lang=en\|tanglish\|ta` | `{ languages: [{ id, label, nativeLabel }], chapters: [{ slug, number, title, description, available }] }` | `routes/docs.ts:154` |
| `GET /api/docs/:lang/:slug` | Strict allowlists (`400` invalid, `404` missing) | `{ lang, slug, title, content, headings: [{ level, text, id }], readingTimeMin }` | `routes/docs.ts:184` |

### Skills (`/api/skills`)

**Theory:** Skills store reusable engineering playbooks (`instructionsMd`), glob `triggerPatterns`, and `allowedTools` attached to agents or workspaces.

| Method & Path | Payload / Query | Response | Status Codes |
| :--- | :--- | :--- | :--- |
| `GET /api/skills` | `?q=` (matches `name`, `slug`, `description`) | `{ skills: Skill[] }` | `200` |
| `POST /api/skills` | `{ name, slug?, description, triggerPatterns?, allowedTools?, instructionsMd }` | `{ skill }` | `201`, `400` |
| `PUT /api/skills/:id` | Partial skill payload | `{ skill }` | `200`, `400`, `404` |
| `DELETE /api/skills/:id` | — | `{ ok: true }` | `200`, `404` |

### Agents (`/api/agents`)

**Theory:** Agents define persona `systemPrompt`, `avatarColor`, default LLM provider/model (`anthropic`, `google`, `openai`, `ollama`), and `skillIds`.

| Method & Path | Payload / Query | Response | Status Codes |
| :--- | :--- | :--- | :--- |
| `GET /api/agents` | `?q=&workspaceId=&includeWorkspace=1` (global agents when `workspaceId` omitted; global + workspace-scoped when `workspaceId` set) | `{ agents: Agent[] }` | `200` |
| `POST /api/agents` | `{ name, roleTitle, avatarColor?, systemPrompt, defaultProvider?, defaultModel?, skillIds? }` | `{ agent }` | `201`, `400` |
| `POST /api/agents/:id/duplicate` | — | `{ agent }` (suffixed `" Copy"`) | `201`, `404` |
| `PUT /api/agents/:id` | Partial agent payload | `{ agent }` | `200`, `400`, `404` |
| `DELETE /api/agents/:id` | — | `{ ok: true }` | `200`, `404` |

### Prompts (`/api/prompts`)

| Method & Path | Payload / Query | Response | Status Codes |
| :--- | :--- | :--- | :--- |
| `GET /api/prompts` | `?q=&category=` | `{ prompts: Prompt[] }` | `200` |
| `POST /api/prompts` | `{ title, slug?, category?, description, content, tags? }` | `{ prompt }` | `201`, `400` |
| `POST /api/prompts/:id/duplicate` | — | `{ prompt }` | `201`, `404` |
| `PUT /api/prompts/:id` | Partial prompt payload | `{ prompt }` | `200`, `400`, `404` |
| `DELETE /api/prompts/:id` | — | `{ ok: true }` | `200`, `404` |

### BYOK Vault (`/api/byok`)

**Theory:** Manages encrypted provider credentials. Responses always return `maskedKey` rather than plaintext secrets and indicate `source: 'vault' | 'env' | 'none'`.

| Method & Path | Payload / Query | Response | Status Codes |
| :--- | :--- | :--- | :--- |
| `GET /api/byok` | — | `{ providers: ProviderStatus[], anyReady: boolean }` | `200` |
| `GET /api/byok/ollama/models` | `?baseUrl=http://localhost:11434` | `{ ok, models, error? }` | `200` |
| `POST /api/byok/verify` | `{ provider, apiKey?, baseUrl?, defaultModel, skipRemoteCheck? }` | `{ ok, provider, verified, models?, error? }` | `200`, `400` |
| `DELETE /api/byok/:provider` | — | `{ ok: true }` | `200` |

### Workspaces, Files & Chat (`/api/workspaces`)

| Method & Path | Payload / Query | Response | Status Codes |
| :--- | :--- | :--- | :--- |
| `GET /api/workspaces` | — | `{ workspaces: Workspace[] }` | `200` |
| `GET /api/workspaces/browse-dirs` | `?path=` | Local directory entries & drive roots | `200`, `400` |
| `POST /api/workspaces/init` | `{ mode: 'local', localPath }` or `{ mode: 'clone', gitUrl, parentDir, folderName?, cloneId? }` | `{ workspace, scan }` | `200`, `400` |
| `GET /api/workspaces/:id` | — | `{ workspace, scan }` | `200`, `404` |
| `POST /api/workspaces/:id/scan` | — | `{ profile: RepoProfile, suggestedAgents: SuggestedAgent[], workspace }` | `200`, `400`, `404` |
| `POST /api/workspaces/:id/rescan` | — | `{ workspace, scan }` | `200`, `404` |
| `POST /api/workspaces/:id/bootstrap/agents` | `{ agents: SuggestedAgent[] }` | `{ agents: Agent[], workspace }` (`201`, replaces prior `isAutoGenerated` workspace agents) | `201`, `400`, `404` |
| `POST /api/workspaces/:id/bootstrap/greenfield` | `{ projectName, projectGoal, preferredStack?, targetUsers? }` | `GreenfieldDocBundle` (no disk writes) | `200`, `400`, `404` |
| `POST /api/workspaces/:id/files/apply` | `{ files: Array<{ path, content }> }` | `{ ok: true, writtenPaths: string[] }` (guarded by `resolveSafeWorkspacePath`) | `200`, `400`, `404` |
| `PUT /api/workspaces/:id/squad` | `{ squadAgentIds?, squadSkillIds?, agentModelOverrides?, safetyMode?, stage? }` | `{ workspace }` | `200`, `400`, `404` |
| `GET /api/workspaces/:id/files` | — | `{ tree: FileTreeNode[], branch: string \| null }` | `200`, `404` |
| `GET /api/workspaces/:id/file` | `?path=<relativePath>` | `{ path, content }` (sandboxed via `resolveSafeWorkspacePath`) | `200`, `400`, `404` |
| `GET /api/workspaces/:id/messages` | `?channel=` | `{ messages: ChatMessage[] }` | `200` |
| `DELETE /api/workspaces/:id/messages` | `?channel=` (optional; omits to delete all workspace messages) | `{ ok: true, deleted: number }` | `200`, `404` |
| `POST /api/workspaces/:id/chat` | `{ channel, prompt }` | `{ ok: true, accepted: true }` (async orchestration) | `202`, `400` |
| `POST /api/workspaces/:id/artifacts/diff` | `{ messageId, artifactId, action: 'accept' \| 'reject' }` | `{ ok: true, artifact }` | `200`, `400`, `404` |
| `POST /api/workspaces/:id/artifacts/terminal` | `{ messageId, artifactId, action: 'run' \| 'skip' }` | `{ ok: true, artifact }` | `200`, `400`, `404` |
| `DELETE /api/workspaces/:id` | — | `{ ok: true }` (deletes workspace-scoped agents, messages, and workspace) | `200` |

### Practice: Test an Endpoint with PowerShell

```powershell
Invoke-RestMethod -Uri "http://localhost:4173/api/health"
Invoke-RestMethod -Uri "http://localhost:4173/api/byok"
```

---

## 3. WebSocket & Artifact Contracts

### Event Stream (`/ws?workspaceId=...`)

- **Client → Server:** `{ "type": "subscribe", "workspaceId": "ws-..." }`
- **Server → Client (`WsServerEvent` in `packages/server/src/services/ws-hub.ts:3-11`):**
  - `agent:status` — `{ type, workspaceId, agentId, agentName, status: 'idle' | 'thinking' | 'coding' }`
  - `chat:chunk` — `{ type, workspaceId, channel, messageId, agentId, agentName, agentColor, delta }`
  - `chat:message` — `{ type, workspaceId, channel, message }`
  - `chat:handoff` — `{ type, workspaceId, channel, fromAgent, toAgent, reason }`
  - `fs:changed` — `{ type, workspaceId, event, path }`
  - `clone:progress` — `{ type, cloneId, stage, progress, message }`
  - `clone:done` — `{ type, cloneId, workspaceId }`
  - `clone:error` — `{ type, cloneId, error }`

### Terminal Stream (`/ws/terminal?workspaceId=...`)

- **Client → Server:** JSON `{ "type": "input", "data": "..." }` (or raw text) and `{ "type": "resize" }`.
- **Server → Client:** UTF-8 shell output chunks with `\r\n` normalization.

> [!WARNING]
> **[Needs Verification]:** `{ type: 'resize' }` frames on `/ws/terminal` are currently no-ops (`packages/server/src/services/terminal.ts:48-50`) because `terminal.ts` uses `child_process.spawn` rather than `node-pty`.

### Message Artifacts (`MessageArtifact`)

<SvgDiagram
  src="/diagrams/04-safety-gates.svg"
  alt="PadAI DiffArtifact and TerminalArtifact safety gate contract flow"
  caption="How propose_file_edit (DiffArtifact) and propose_terminal_command (TerminalArtifact) move through ask vs. auto safety gates"
  aspectRatio="960 / 560"
/>

- **`DiffArtifact`:**
  ```ts
  {
    kind: 'diff',
    id: string,
    filePath: string,
    summary: string,
    oldContent: string,
    newContent: string,
    status: 'pending' | 'accepted' | 'rejected'
  }
  ```
- **`TerminalArtifact`:**
  ```ts
  {
    kind: 'terminal',
    id: string,
    command: string,
    reason: string,
    status: 'pending' | 'ran' | 'skipped',
    output?: string,
    exitCode?: number
  }
  ```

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

> [!TIP]
> Whenever you update any route payload, `WsServerEvent`, or `MessageArtifact` shape in `@padai/server`, mirror the exact TypeScript definition in `packages/web/src/types/padai.ts` and `packages/web/src/lib/api.ts`.
