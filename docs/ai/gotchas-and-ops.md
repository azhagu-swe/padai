# Gotchas, Environment & Ops Runbook

## Environment Variables (`process.env.*`)

> Note: No `.env.example` exists in repo; below extracted from codebase references.

| Variable | Req | Default / Behavior | Consumed In |
| :--- | :---: | :--- | :--- |
| `PORT` | Opt | `4173` | `bin/padai.mjs`, `packages/server/src/index.ts` |
| `NODE_ENV` | Opt | Triggers static web serving when `'production'` | `packages/server/src/app.ts` |
| `PADAI_WEB_DIST` | Opt | Set by `bin/padai.mjs` -> `packages/web/dist` | `bin/padai.mjs`, `packages/server/src/app.ts` |
| `PADAI_HOME` | Opt | `~/.padai` (holds `padai.db` & `.secret.key`) | `packages/server/src/db/index.ts` |
| `PADAI_DB_PATH` | Opt | `<PADAI_HOME>/padai.db` (override in tests!) | `packages/server/src/db/index.ts` |
| `ANTHROPIC_API_KEY` | Opt | Env fallback if `anthropic` not in vault | `packages/server/src/services/ai-providers.ts` |
| `GOOGLE_GENERATIVE_AI_API_KEY` / `GEMINI_API_KEY` | Opt | Env fallback if `google` not in vault | `packages/server/src/services/ai-providers.ts` |
| `OPENAI_API_KEY` | Opt | Env fallback if `openai` not in vault | `packages/server/src/services/ai-providers.ts` |
| `SHELL` | Opt | `/bin/sh` (non-win32; win32 uses `powershell.exe -NoLogo`) | `packages/server/src/services/terminal.ts` |

## Port Allocation Map

| Port | Process | Notes |
| :---: | :--- | :--- |
| `4173` | `@padai/server` & `node bin/padai.mjs start` | Binds `0.0.0.0:4173`; serves `/api/*`, `/ws`, `/ws/terminal`, and prod SPA |
| `5173` | `@padai/web` (`vite --port 5173`) | Proxies `/api` & `/ws` -> `127.0.0.1:4173` (`packages/web/vite.config.mjs`) |

## Operational Gotchas & Hygiene Backlog

- **Windows PowerShell 5.1:** Workspace shell uses `;` + `if ($?) { ... }` (not `&&`/`||`). PTY spawns `powershell.exe -NoLogo` cleanly on Windows; `resize` messages are currently no-ops (`terminal.ts:48`).
- **Static Serving Guard:** In dev (`tsx watch src/index.ts`), `PADAI_WEB_DIST` is unset and `app.ts` skips serving `packages/web/dist` unless `NODE_ENV=production`.
- **Startup Schema Migrations:** `packages/server/src/db/index.ts:ensureColumnMigrations` runs `PRAGMA table_info(...)` + idempotent `ALTER TABLE ... ADD COLUMN` on startup so existing `~/.padai/padai.db` files receive new columns cleanly.
- **Single-Run Seeding:** `ensureSeedData()` uses `.onConflictDoNothing()`. Adding new built-in rows works idempotently via `pnpm db:seed`, while modifying existing built-in rows requires updating or deleting rows in SQLite.
- **Advisory Architecture Backlog (Known Debt):**
  1. Extract duplicated DTO/artifact types (`packages/web/src/types/padai.ts`) into a shared `@padai/shared` package.
  2. Split >400-line files (`WorkspaceCommandCenter.tsx`, `orchestrator.ts`, `scanner.ts`, `SkillsPage.tsx`, `AgentsPage.tsx`, `WorkspaceInitPage.tsx`, `AppShell.tsx`, `ByokPage.tsx`).
  3. Unify root `cli-banner.ts` with inline banner in `bin/padai.mjs`.
  4. Expand frontend Vitest coverage beyond `packages/web/src/__tests__/{app,i18n}.test.ts`, and audit unused `@modelcontextprotocol/sdk` dependency.

## Agent Definition of Done (DoD)

1. `pnpm verify:agent` (or targeted `typecheck` + `test` + `pnpm check:boundaries`) passes with exit `0`.
2. Zero cross-workspace relative imports or version drift introduced.
3. Mirror any API/WS/Schema changes across `@padai/server` and `@padai/web/src/{types/padai.ts,lib/api.ts}`.
4. Update affected `AGENTS.md` / `docs/ai/*.md` if routes, tables, scripts, or workspaces changed.
