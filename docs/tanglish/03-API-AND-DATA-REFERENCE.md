> [English](../en/03-API-AND-DATA-REFERENCE.md) | **Tanglish** | [தமிழ்](../ta/03-API-AND-DATA-REFERENCE.md) · [← Previous: Developer Guide](./02-DEVELOPER-GUIDE.md) | [Next: Contributing & Troubleshooting →](./04-CONTRIBUTING-AND-TROUBLESHOOTING.md)

# PadAI (படை) — API & Data Reference (Tanglish)

Indha reference doc-la PadAI-oda complete SQLite schema, REST API endpoints, WebSocket event contracts, LLM tool/artifact schemas, and environment variables ellame accurate-aa documented-aa irukku. Backend route or frontend `api.ts` / `types/padai.ts` touch panra appo idha cheat sheet-aa use pannikalam.

---

## Table of Contents

1. [SQLite Database Schema (`schema.ts` & `db/index.ts`)](#1-sqlite-database-schema-schemats--dbindexts)
2. [REST API Reference (`/api/*`)](#2-rest-api-reference-api)
3. [WebSocket Contracts (`/ws` & `/ws/terminal`)](#3-websocket-contracts-ws--wsterminal)
4. [Artifacts & Agent Tool Contracts](#4-artifacts--agent-tool-contracts)
5. [Environment Variables & Port Map](#5-environment-variables--port-map)

---

## 1. SQLite Database Schema (`schema.ts` & `db/index.ts`)

### Theory: Data Model Overview

PadAI single-file SQLite (`better-sqlite3` + Drizzle ORM) use pannudhu. Default location `~/.padai/padai.db`. Arrays and nested objects JSON text columns-aa store aagi route handlers-la `hydrate*()` functions moolama parse aagum.

```mermaid
erDiagram
    WORKSPACES ||--o{ MESSAGES : "has channel history"
    WORKSPACES {
        text id PK
        text name
        text root_path UK
        text git_remote
        text tech_stack "JSON string[]"
        text squad_agent_ids "JSON string[]"
        text squad_skill_ids "JSON string[]"
        text agent_model_overrides "JSON Record"
        text safety_mode "ask | auto"
        integer stage "1..4"
        text mode "unscanned | existing | greenfield"
        text repo_profile_json "JSON RepoProfile"
        integer bootstrapped_at
        integer last_opened_at
        integer created_at
    }
    MESSAGES {
        text id PK
        text workspace_id
        text channel "squad-group or agentId"
        text sender_type "user | agent | system | handoff"
        text agent_id
        text agent_name
        text agent_color
        text content
        text artifacts "JSON MessageArtifact[]"
        text token_usage "JSON TokenUsage"
        integer created_at
    }
    AGENTS {
        text id PK
        text name
        text role_title
        text avatar_color
        text system_prompt
        text default_provider
        text default_model
        text skill_ids "JSON string[]"
        text workspace_id FK "NULL = global"
        integer is_auto_generated "0 | 1"
        text rationale
        integer is_builtin
        integer created_at
        integer updated_at
    }
    SKILLS {
        text id PK
        text name
        text slug UK
        text description
        text trigger_patterns "JSON string[]"
        text allowed_tools "JSON string[]"
        text instructions_md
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
        text tags "JSON string[]"
        integer is_builtin
        integer created_at
        integer updated_at
    }
    BYOK_KEYS {
        text id PK
        text provider UK
        text encrypted_secret "AES-256-GCM JSON"
        text base_url
        text default_model
        integer verified
        integer updated_at
    }
```

### Table Details & Built-in Seed Counts

| Table | Primary Key | Unique / Index | JSON Text Columns | Built-in Seed (`seed.ts`) |
| :--- | :--- | :--- | :--- | :--- |
| `skills` | `id` | `slug` (`UNIQUE`) | `trigger_patterns`, `allowed_tools` | **6** (`codebase-architect`, `fullstack-feature-builder`, `unit-integration-tester`, `security-lint-auditor`, `git-pr-release-specialist`, `docker-cicd-engineer`) |
| `agents` | `id` | `workspace_id` FK → `workspaces.id` (`ON DELETE CASCADE`) | `skill_ids` | **4** (`Thalaivan`, `Kavi`, `Porul`, `Kaval`) |
| `byok_keys` | `id` | `provider` (`UNIQUE`) | — (`encrypted_secret` AES-256-GCM payload) | **0** |
| `workspaces` | `id` | `root_path` (`UNIQUE`) | `tech_stack`, `squad_agent_ids`, `squad_skill_ids`, `agent_model_overrides`, `repo_profile_json` | **0** |
| `messages` | `id` | `idx_messages_ws_channel(workspace_id, channel, created_at)` | `artifacts`, `token_usage` | **0** |
| `prompts` | `id` | `slug` (`UNIQUE`) | `tags` | **9** (`prompt-arch-rfc`, `prompt-react-responsive`, `prompt-backend-hardening`, `prompt-vitest-suite`, `prompt-security-scan`, `prompt-pr-changelog`, `prompt-uiux-principal-audit`, `prompt-tech-docs-architect`, `prompt-agent-native-blueprint`) |

---

## 2. REST API Reference (`/api/*`)

Ella endpoints-um `@padai/server`-la (`http://localhost:4173`) CORS enabled-oda serve aagum. Errors standard JSON `{ "error": ... }` format-la `400` / `404` / `500` status kooda varum.

### Health

| Method | Path | Response |
| :--- | :--- | :--- |
| `GET` | `/api/health` | `200`: `{ "ok": true, "name": "PadAI", "version": "1.0.0", "timestamp": 1700000000000 }` |

### Skills (`/api/skills`)

| Method | Path | Query / Body | Response |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/skills` | `?q=` (filters name, slug, description) | `200`: `{ skills: Skill[] }` |
| `POST` | `/api/skills` | `{ name, slug?, description, triggerPatterns?, allowedTools?, instructionsMd }` | `201`: `{ skill }` |
| `PUT` | `/api/skills/:id` | Partial skill payload | `200`: `{ skill }` / `404` |
| `DELETE` | `/api/skills/:id` | — | `200`: `{ ok: true }` / `404` |

### Agents (`/api/agents`)

| Method | Path | Query / Body | Response |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/agents` | `?q=&workspaceId=&includeWorkspace=1` (global agents or workspace-scoped + global) | `200`: `{ agents: Agent[] }` |
| `POST` | `/api/agents` | `{ name, roleTitle, avatarColor?, systemPrompt, defaultProvider?, defaultModel?, skillIds? }` | `201`: `{ agent }` |
| `POST` | `/api/agents/:id/duplicate` | — | `201`: `{ agent }` (`"<Name> Copy"`, `isBuiltin: false`) |
| `PUT` | `/api/agents/:id` | Partial agent payload | `200`: `{ agent }` / `404` |
| `DELETE` | `/api/agents/:id` | — | `200`: `{ ok: true }` / `404` |

### Prompts (`/api/prompts`)

| Method | Path | Query / Body | Response |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/prompts` | `?q=&category=` (`category=all` shows all) | `200`: `{ prompts: PromptTemplate[] }` |
| `POST` | `/api/prompts` | `{ title, slug?, category?, description, content, tags? }` | `201`: `{ prompt }` |
| `POST` | `/api/prompts/:id/duplicate` | — | `201`: `{ prompt }` |
| `PUT` | `/api/prompts/:id` | Partial prompt payload | `200`: `{ prompt }` / `404` |
| `DELETE` | `/api/prompts/:id` | — | `200`: `{ ok: true }` / `404` |

### BYOK Vault (`/api/byok`)

Supported `provider` enum: `'anthropic' | 'google' | 'openai' | 'ollama'`.

| Method | Path | Query / Body | Response |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/byok` | — | `200`: `{ providers: ByokProviderInfo[], anyReady: boolean }` (never returns raw key, only `maskedKey` & `source: 'vault' \| 'env' \| 'none'`) |
| `GET` | `/api/byok/ollama/models` | `?baseUrl=http://localhost:11434` | `200`: `{ ok: boolean, models: string[], error? }` |
| `POST` | `/api/byok/verify` | `{ provider, apiKey?, baseUrl?, defaultModel, skipRemoteCheck? }` | `200`: `{ ok: true, provider, verified, models? }` / `400` if remote verification fails |
| `DELETE` | `/api/byok/:provider` | — | `200`: `{ ok: true }` |

### Workspaces & Orchestration (`/api/workspaces`)

| Method | Path | Query / Body | Response |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/workspaces` | — | `200`: `{ workspaces: Workspace[] }` ordered by `lastOpenedAt` desc |
| `GET` | `/api/workspaces/browse-dirs` | `?path=` | `200`: `{ currentPath, parentPath, drives, directories }` |
| `POST` | `/api/workspaces/init` | `mode: 'local'` (`{ localPath }`) OR `mode: 'clone'` (`{ gitUrl, parentDir, folderName?, cloneId? }`) | `200`: `{ workspace, scan }` / `400` |
| `GET` | `/api/workspaces/:id` | — | `200`: `{ workspace, scan }` / `404` |
| `POST` | `/api/workspaces/:id/scan` | — | `200`: `{ profile: RepoProfile, suggestedAgents: SuggestedAgent[], workspace }` |
| `POST` | `/api/workspaces/:id/rescan` | — | `200`: `{ workspace, scan }` |
| `POST` | `/api/workspaces/:id/bootstrap/agents` | `{ agents: SuggestedAgent[] }` | `201`: `{ agents: Agent[], workspace }` |
| `POST` | `/api/workspaces/:id/bootstrap/greenfield` | `{ projectName, projectGoal, preferredStack?, targetUsers? }` | `200`: `GreenfieldDocBundle` (no disk writes) |
| `POST` | `/api/workspaces/:id/files/apply` | `{ files: Array<{ path, content }> }` | `200`: `{ ok: true, writtenPaths }` (`resolveSafeWorkspacePath` guarded) |
| `PUT` | `/api/workspaces/:id/squad` | `{ squadAgentIds?, squadSkillIds?, agentModelOverrides?, safetyMode?, stage? }` | `200`: `{ workspace }` |
| `GET` | `/api/workspaces/:id/files` | — | `200`: `{ tree: FileTreeNode[], branch: string \| null }` |
| `GET` | `/api/workspaces/:id/file` | `?path=<relativePath>` | `200`: `{ path, content }` / `400` (if path escapes root or missing) |
| `GET` | `/api/workspaces/:id/messages` | `?channel=` | `200`: `{ messages: ChatMessage[] }` |
| `DELETE` | `/api/workspaces/:id/messages` | `?channel=` (optional; omits = clears all channels) | `200`: `{ ok: true, deleted: number }` |
| `POST` | `/api/workspaces/:id/chat` | `{ channel?: string, prompt: string }` | `202`: `{ ok: true, accepted: true }` |
| `POST` | `/api/workspaces/:id/artifacts/diff` | `{ messageId, artifactId, action: 'accept' \| 'reject' }` | `200`: `{ ok: true, artifact }` |
| `POST` | `/api/workspaces/:id/artifacts/terminal` | `{ messageId, artifactId, action: 'run' \| 'skip' }` | `200`: `{ ok: true, artifact }` |
| `DELETE` | `/api/workspaces/:id` | — | `200`: `{ ok: true }` (deletes workspace-scoped agents, messages, and workspace row) |

#### Practice Example: Chat Trigger + Diff Approval (PowerShell)

```powershell
# 1. Start orchestration turn
$body = @{ channel = "squad-group"; prompt = "@Porul health route check pannunga" } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri "http://localhost:4173/api/workspaces/ws-1234abcd/chat" -ContentType "application/json" -Body $body

# 2. Accept a pending DiffArtifact
$diffBody = @{ messageId = "<msg-uuid>"; artifactId = "<artifact-uuid>"; action = "accept" } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri "http://localhost:4173/api/workspaces/ws-1234abcd/artifacts/diff" -ContentType "application/json" -Body $diffBody
```

---

## 3. WebSocket Contracts (`/ws` & `/ws/terminal`)

### A. Workspace Event Stream: `WS /ws?workspaceId=<id>`

Connect panna aprom client workspace filter subscribe pannalam:

```json
{ "type": "subscribe", "workspaceId": "ws-1234abcd" }
```

Server -> Client `WsServerEvent` union (`packages/server/src/services/ws-hub.ts`):

| `type` | Payload Fields | Trigger |
| :--- | :--- | :--- |
| `agent:status` | `workspaceId, agentId, agentName, status ('idle' \| 'thinking' \| 'coding')` | Agent turn start / `propose_file_edit` / finish |
| `chat:chunk` | `workspaceId, channel, messageId, agentId, agentName, agentColor, delta` | Streaming text token delta |
| `chat:message` | `workspaceId, channel, message (ChatMessage)` | Final persisted message (user, agent, handoff, or system) |
| `chat:handoff` | `workspaceId, channel, fromAgent, toAgent, reason` | Handover event type contract |
| `fs:changed` | `workspaceId, event ('add' \| 'change' \| 'unlink'), path` | `chokidar` detects workspace file change |
| `clone:progress` | `cloneId, stage, progress, message` | `simple-git` clone progress |
| `clone:done` | `cloneId, workspaceId` | Clone completion event type contract |
| `clone:error` | `cloneId, error` | Git clone failure |

### B. Interactive Terminal Stream: `WS /ws/terminal?workspaceId=<id>`

- **Client -> Server:**
  - JSON input: `{ "type": "input", "data": "git status\r" }` (or raw text fallback)
  - JSON resize: `{ "type": "resize" }`
- **Server -> Client:** Raw UTF-8 terminal output chunks (with `\r\n` normalization).

> [!NOTE]
> **[Needs Verification]** `packages/server/src/services/terminal.ts` uses `node:child_process` (`spawn`), so `{ "type": "resize" }` frames are currently ignored (no-op). `node-pty` integrate panna dhaan true PTY resize work aagum.

---

## 4. Artifacts & Agent Tool Contracts

<SvgDiagram
  src="/diagrams/04-safety-gates.svg"
  alt="PadAI DiffArtifact matrum TerminalArtifact safety gate contracts"
  caption="propose_file_edit (DiffArtifact) matrum propose_terminal_command (TerminalArtifact) safetyMode gates flow"
  aspectRatio="960 / 560"
/>

### Artifact Shapes (`packages/web/src/types/padai.ts` <-> `orchestrator.ts`)

```ts
export interface DiffArtifact {
  kind: 'diff';
  id: string;
  filePath: string;
  summary: string;
  oldContent: string;
  newContent: string;
  status: 'pending' | 'accepted' | 'rejected';
}

export interface TerminalArtifact {
  kind: 'terminal';
  id: string;
  command: string;
  reason: string;
  status: 'pending' | 'ran' | 'skipped';
  output?: string;
  exitCode?: number;
}
```

### Stage 2 Bootstrapper Contracts (`types/padai.ts`)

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

### LLM Agent Tools (`streamText`, `maxSteps: 6`)

| Tool Name | Input Schema | Purpose & Limits |
| :--- | :--- | :--- |
| `list_files` | `{}` | File tree up to depth `3` (truncated at `12,000` chars) |
| `search_code` | `{ query: string }` | Case-insensitive literal substring match across repo (max `40` hits, depth `<= 5`, skips files `> 250 KB`) |
| `read_file` | `{ filePath: string }` | Safe read via `resolveSafeWorkspacePath` (truncated at `256 KB`) |
| `propose_file_edit` | `{ filePath, summary, newContent }` | Generates `DiffArtifact` (writes immediately only if `safetyMode === 'auto'`) |
| `propose_terminal_command` | `{ command, reason }` | Generates `TerminalArtifact` (`status: 'pending'`, waits for user Run/Skip) |

> [!NOTE]
> **[Needs Verification]** `@modelcontextprotocol/sdk` (`^1.8.0`) `packages/server/package.json`-la declared-aa irundhaalum, currently active MCP server/client endpoints or tool bridges codebase-la implement pannapadala.

---

## 5. Environment Variables & Port Map

Root-la `.env.example` irukku. Ella variables-um optional:

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `PORT` | `4173` | `@padai/server` & `padai start` HTTP/WS listen port |
| `NODE_ENV` | unset | `'production'`-na `packages/web/dist` static-aa serve pannum |
| `PADAI_WEB_DIST` | unset (`bin/padai.mjs` sets it) | Static web bundle path override |
| `PADAI_HOME` | `~/.padai` | Stores `padai.db` & `.secret.key` |
| `PADAI_DB_PATH` | `<PADAI_HOME>/padai.db` | Override SQLite DB path (must set in tests!) |
| `ANTHROPIC_API_KEY` | unset | Env fallback if `anthropic` not in BYOK vault |
| `GOOGLE_GENERATIVE_AI_API_KEY` / `GEMINI_API_KEY` | unset | Env fallback if `google` not in BYOK vault |
| `OPENAI_API_KEY` | unset | Env fallback if `openai` not in BYOK vault |
| `SHELL` | `/bin/sh` (POSIX) | Shell used by `/ws/terminal` on non-Windows (`win32` uses `powershell.exe -NoLogo`) |

### Port Map

| Port | Process | Role |
| :---: | :--- | :--- |
| `4173` | `@padai/server` / `node bin/padai.mjs start` | Binds `0.0.0.0:4173` — serves `/api/*`, `/ws`, `/ws/terminal`, and prod SPA |
| `5173` | `@padai/web` (`vite --port 5173`) | Dev UI — proxies `/api` & `/ws` -> `127.0.0.1:4173` |

---

> [English](../en/03-API-AND-DATA-REFERENCE.md) | **Tanglish** | [தமிழ்](../ta/03-API-AND-DATA-REFERENCE.md) · [← Previous: Developer Guide](./02-DEVELOPER-GUIDE.md) | [Next: Contributing & Troubleshooting →](./04-CONTRIBUTING-AND-TROUBLESHOOTING.md)
