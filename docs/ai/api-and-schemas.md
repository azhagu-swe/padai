# API, Schemas & Event Contracts

## SQLite Tables (`packages/server/src/db/schema.ts` & `db/index.ts`)

| Table | PK | Unique / Indexes | JSON Text Columns | Source Model |
| :--- | :--- | :--- | :--- | :--- |
| `skills` | `id` | `slug` (UNIQUE) | `trigger_patterns`, `allowed_tools` | `schema.ts:3` |
| `agents` | `id` | `workspace_id` FK -> `workspaces.id` | `skill_ids` | `schema.ts:16` |
| `byok_keys` | `id` | `provider` (UNIQUE) | — (`encrypted_secret` AES-256-GCM) | `schema.ts:33` |
| `workspaces` | `id` | `root_path` (UNIQUE) | `tech_stack`, `squad_agent_ids`, `squad_skill_ids`, `agent_model_overrides`, `repo_profile_json` | `schema.ts:43` |
| `messages` | `id` | `idx_messages_ws_channel(workspace_id, channel, created_at)` | `artifacts`, `token_usage` | `schema.ts:55` |
| `prompts` | `id` | `slug` (UNIQUE) | `tags` | `schema.ts:69` |

## Built-in Seed Counts (`packages/server/src/db/seed.ts`)

- **Skills (`6`):** `codebase-architect`, `fullstack-feature-builder`, `unit-integration-tester`, `security-lint-auditor`, `git-pr-release-specialist`, `docker-cicd-engineer`
- **Agents (`4`):** `Thalaivan` (orchestrator), `Kavi` (frontend), `Porul` (backend), `Kaval` (QA/security)
- **Prompts (`9`):** `prompt-arch-rfc`, `prompt-react-responsive`, `prompt-backend-hardening`, `prompt-vitest-suite`, `prompt-security-scan`, `prompt-pr-changelog`, `prompt-uiux-principal-audit`, `prompt-tech-docs-architect`, `prompt-agent-native-blueprint`

## REST Endpoints (`packages/server/src/app.ts`)

| Domain | Endpoints | Anchor |
| :--- | :--- | :--- |
| Health | `GET /api/health` | `app.ts:32` |
| Skills | `GET /api/skills?q=`, `POST /api/skills`, `PUT /api/skills/:id`, `DELETE /api/skills/:id` | `routes/skills.ts` |
| Agents | `GET /api/agents?q=&workspaceId=&includeWorkspace=1`, `POST /api/agents`, `POST /api/agents/:id/duplicate`, `PUT /api/agents/:id`, `DELETE /api/agents/:id` | `routes/agents.ts` |
| Prompts | `GET /api/prompts?q=&category=`, `POST /api/prompts`, `POST /api/prompts/:id/duplicate`, `PUT /api/prompts/:id`, `DELETE /api/prompts/:id` | `routes/prompts.ts` |
| BYOK | `GET /api/byok`, `GET /api/byok/ollama/models?baseUrl=`, `POST /api/byok/verify`, `DELETE /api/byok/:provider` | `routes/byok.ts` |
| Workspaces | `GET /api/workspaces`, `GET /browse-dirs?path=`, `POST /init` (`local`\|`clone`), `GET /:id`, `POST /:id/scan`, `POST /:id/rescan`, `POST /:id/bootstrap/agents`, `POST /:id/bootstrap/greenfield`, `POST /:id/files/apply`, `PUT /:id/squad`, `GET /:id/files`, `GET /:id/file?path=`, `GET /:id/messages?channel=`, `POST /:id/chat` (202), `POST /:id/artifacts/diff`, `POST /:id/artifacts/terminal`, `DELETE /:id` | `routes/workspaces.ts` |

## WebSocket & Artifact Contracts

- **Event Stream (`/ws?workspaceId=...`, `services/ws-hub.ts:WsServerEvent`):**
  - Client -> Server: `{ type: 'subscribe', workspaceId }`
  - Server -> Client: `agent:status` | `chat:chunk` | `chat:message` | `chat:handoff` | `fs:changed` | `clone:progress` | `clone:done` | `clone:error`
- **Terminal Stream (`/ws/terminal?workspaceId=...`, `services/terminal.ts`):**
  - Client -> Server JSON `{ type: 'input', data }` (or raw text) and `{ type: 'resize' }`; Server -> Client UTF-8 shell chunks.
- **Artifacts (`packages/server/src/services/orchestrator.ts` <-> `packages/web/src/types/padai.ts`):**
  - `DiffArtifact`: `{ kind: 'diff', id, filePath, summary, oldContent, newContent, status: 'pending' | 'accepted' | 'rejected' }`
  - `TerminalArtifact`: `{ kind: 'terminal', id, command, reason, status: 'pending' | 'ran' | 'skipped', output?, exitCode? }`
- **Stage 2 Bootstrapper Contracts (`services/{scanner,bootstrapper}.ts` <-> `packages/web/src/types/padai.ts`):**
  - `WorkspaceMode`: `'unscanned' | 'existing' | 'greenfield'`
  - `RepoProfile`: `{ mode: 'existing' | 'greenfield', languages, frameworks, databases, testRunners, packageManager, hasExistingAgentDocs, detectedFiles }`
  - `SuggestedAgent`: `{ slug, name, role, rationale, systemPrompt, recommendedSkillSlugs, selectedByDefault }`
  - `GreenfieldDocBundle`: `{ files: Array<{ path, content, summary }>, suggestedAgents: SuggestedAgent[] }`
