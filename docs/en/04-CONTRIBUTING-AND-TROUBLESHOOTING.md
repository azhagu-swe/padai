# 04. Contributing & Troubleshooting

> **Language:** **English** | [Tanglish](../tanglish/04-CONTRIBUTING-AND-TROUBLESHOOTING.md) | [தமிழ்](../ta/04-CONTRIBUTING-AND-TROUBLESHOOTING.md)
> **Navigation:** [← Previous: API & Data Reference](03-API-AND-DATA-REFERENCE.md) | Next: *End of Guides*

This guide covers PadAI's engineering guardrails, verification harness, contribution workflow, and solutions to common local environment issues.

---

## 1. Environment Variables Reference

### Theory
All environment variables are optional (documented in `.env.example`). PadAI defaults to local SQLite storage in `~/.padai` and port `4173`.

### Practice

| Variable | Required | Default | Purpose | Consumed In |
| :--- | :---: | :--- | :--- | :--- |
| `PORT` | Opt | `4173` | HTTP & WebSocket server port | `bin/padai.mjs`, `packages/server/src/index.ts` |
| `NODE_ENV` | Opt | *(unset)* | Enables static web serving when `'production'` | `packages/server/src/app.ts` |
| `PADAI_WEB_DIST` | Opt | `packages/web/dist` | Set by `bin/padai.mjs` to serve built SPA | `bin/padai.mjs`, `packages/server/src/app.ts` |
| `PADAI_HOME` | Opt | `~/.padai` | Stores `padai.db` and `.secret.key` | `packages/server/src/db/index.ts` |
| `PADAI_DB_PATH` | Opt | `<PADAI_HOME>/padai.db` | Custom SQLite path (override in tests!) | `packages/server/src/db/index.ts` |
| `ANTHROPIC_API_KEY` | Opt | *(unset)* | Env fallback if `anthropic` not in vault | `packages/server/src/services/ai-providers.ts` |
| `GOOGLE_GENERATIVE_AI_API_KEY` / `GEMINI_API_KEY` | Opt | *(unset)* | Env fallback if `google` not in vault | `packages/server/src/services/ai-providers.ts` |
| `OPENAI_API_KEY` | Opt | *(unset)* | Env fallback if `openai` not in vault | `packages/server/src/services/ai-providers.ts` |
| `SHELL` | Opt | `/bin/sh` | Non-Windows shell (`win32` uses `powershell.exe -NoLogo`) | `packages/server/src/services/terminal.ts` |

> [!WARNING]
> In automated tests, **always** set `process.env.PADAI_HOME` and `process.env.PADAI_DB_PATH` to a temporary directory *before* dynamically importing server modules (`await import('../app.js')`). Otherwise, tests will write to `~/.padai/padai.db`.

---

## 2. Verification Harness & Contribution Workflow

### Theory
PadAI uses two custom Node scripts in `scripts/` to keep contributions fast and structurally safe:
1. **`scripts/verify-agent.mjs` (`pnpm verify:agent`):** Detects git-changed workspaces (`server`, `web`), runs `pnpm --filter @padai/<pkg> typecheck`, runs Vitest if `.test.*` files exist, and runs boundary checks. Pass `--all` to verify everything or `--pkg server` / `--pkg web` to target one package.
2. **`scripts/check-boundaries.mjs` (`pnpm check:boundaries`):** Fails if any package imports outside its own directory via relative paths, uses an undeclared `@padai/*` dependency, imports raw `packages/*/src/` from `bin/`, or drifts from root `AGENTS.md` / `package.json` workspace definitions.

```mermaid
flowchart TD
  Edit["Edit @padai/server or @padai/web"] --> Sync{"Changed schema, API, or WS?"}
  Sync -- "Yes" --> Mirror["Mirror in types/padai.ts, lib/api.ts, docs/ai/*.md"]
  Sync -- "No" --> Verify["Run pnpm verify:agent"]
  Mirror --> Verify
  Verify --> Boundaries["Run pnpm check:boundaries"]
  Boundaries --> Pass["Exit 0 — Ready for Review"]
```

### Practice
Before opening a Pull Request, run:

```powershell
pnpm verify:agent --all
pnpm check:boundaries
```

For targeted server integration tests in `packages/server/src/__tests__/server.test.ts`:

```powershell
pnpm --filter @padai/server test -- -t "BYOK"
```

### Contribution Checklist
- Keep relative imports inside `packages/server/src/**` ending in `.js` (`module: "NodeNext"`).
- Route all workspace file reads/writes through `resolveSafeWorkspacePath` in `packages/server/src/services/workspace-fs.ts`.
- Keep root `AGENTS.md` under 150 lines and package `AGENTS.md` files under 80 lines when adding routes, tables, scripts, or env vars.
- On Windows PowerShell 5.1, use `;` and `if ($?) { ... }` instead of `&&` or `||` in scripts and documented commands.

---

## 3. Troubleshooting Common Issues

### 1. Vite Proxy `500 ECONNREFUSED` on `/api/*`
- **Cause:** Running `pnpm dev:web` (`vite --port 5173`) without `@padai/server` running on port `4173`.
- **Fix:** Run `pnpm dev` from the repository root (starts server and web together), or run `pnpm dev:server` in a second terminal.

### 2. `PadAI server build not found. Run "pnpm build" first.`
- **Cause:** Running `pnpm start` or `node bin/padai.mjs start` before compiling `packages/server/dist` and `packages/web/dist`.
- **Fix:** Run `pnpm build` first, then `pnpm start`.

### 3. Ollama Models Not Showing Up in `/keys`
- **Cause:** Ollama daemon is not running at `http://localhost:11434`, or a custom port is not entered in the base URL field.
- **Fix:** Start Ollama (`ollama serve`), verify `http://localhost:11434/api/tags` responds, and click the refresh icon on the Ollama card in `/keys`.

### 4. Built-In Seed Rows Didn't Update After Code Pull
- **Cause:** `ensureSeedData()` uses `.onConflictDoNothing()`. New built-in rows are inserted automatically, but modified built-in rows with existing IDs are skipped.
- **Fix:** Update or remove the specific row in `~/.padai/padai.db`, or back up and delete `~/.padai/padai.db` if resetting local test data (note: this deletes saved workspaces, chat history, and encrypted vault entries—keep `.secret.key` and re-add keys if reset).

### 5. `better-sqlite3` Native Build Issues on Node Upgrade
- **Cause:** Switching Node.js major versions (or using a non-LTS Node release lacking prebuilt binaries without Visual Studio C++ Build Tools) causes `better_sqlite3.node` binding errors.
- **Fix:** Use Node.js `v22+` LTS and run `pnpm rebuild better-sqlite3` (or install Visual Studio "Desktop development with C++" workload if building from source).

---

## 4. Known Gaps & Roadmap (`[Needs Verification]`)

The following gaps were directly observed in the repository and are tracked for future contributions:

| Area | Current State in Code | Suggested Improvement |
| :--- | :--- | :--- |
| **Terminal Resize** | `packages/server/src/services/terminal.ts:48-50` treats `{ type: 'resize' }` as a no-op using `child_process.spawn`. | Adopt `node-pty` to forward `cols`/`rows` to native PTY sessions. |
| **MCP Integration** | `@modelcontextprotocol/sdk` (`^1.8.0`) is listed in `packages/server/package.json`, but unused in `src/`. | Either wire MCP tool servers into `orchestrator.ts` or prune the unused dependency. |
| **Frontend Tests** | `packages/web/src/__tests__/{app,i18n}.test.ts` cover store state, themes, and i18n; page/component UI tests are not yet present. | Add React component tests (e.g., `DiffCard`, `TerminalCard`, `WorkspaceSetupPage`). |
| **CI/CD & Docker** | No `.github/workflows/` or `Dockerfile` exists in the repository root. | Add GitHub Actions (`pnpm verify:agent --all`, `pnpm build`) and multi-stage container config. |
| **DB Migrations** | `packages/server/src/db/index.ts` uses `CREATE TABLE IF NOT EXISTS` plus `ensureColumnMigrations` (`PRAGMA table_info` + `ALTER TABLE ADD COLUMN`). | Introduce versioned Drizzle migrations if destructive column alterations or data backfills are needed later. |
| **Shared Types & CLI Banner** | `packages/web/src/types/padai.ts` duplicates server types; root `cli-banner.ts` duplicates `bin/padai.mjs` banner. | Extract `@padai/shared` workspace package and unify banner module. |
