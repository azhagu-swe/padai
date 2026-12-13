> [English](../en/04-CONTRIBUTING-AND-TROUBLESHOOTING.md) | **Tanglish** | [தமிழ்](../ta/04-CONTRIBUTING-AND-TROUBLESHOOTING.md) · [← Previous: API & Data Reference](./03-API-AND-DATA-REFERENCE.md) | Next

# PadAI (படை) — Contributing & Troubleshooting (Tanglish)

Indha final guide rendu mukkiyamana vishayangal cover pannudhu:
1. PadAI codebase-la clean-aa **Contribute & Pull Request** submit panradhu epdi?
2. Local dev, Windows PowerShell, SQLite, BYOK Vault, or WebSockets-la issue vandha **Troubleshoot** panradhu epdi?

---

## Table of Contents

1. [Contributing Workflow & Rules (Theory + Practice)](#1-contributing-workflow--rules-theory--practice)
2. [Pull Request Checklist](#2-pull-request-checklist)
3. [Common Issues & Troubleshooting](#3-common-issues--troubleshooting)
4. [Known Debt & `[Needs Verification]` Notes](#4-known-debt--needs-verification-notes)

---

## 1. Contributing Workflow & Rules (Theory + Practice)

### Theory: Monorepo-la Break Aagaama Code Change Panradhu Epdi?

PadAI-la `@padai/server` and `@padai/web` clean boundaries kooda separate-aa irukku. Adhanala contribution panra appo indha 5 core invariants-a follow pannanum:

1. **Workspace Isolation:** `packages/web` never imports relative paths from `packages/server` (or vice versa).
2. **Manual Contract Sync:** API route DTOs, `MessageArtifact`, or `WsServerEvent` change panna `packages/web/src/types/padai.ts` & `packages/web/src/lib/api.ts` rendu-layum sync pannanum.
3. **Server `.js` Import Extensions:** `@padai/server` `NodeNext` module resolution use panradhala relative TS imports ellam `.js`-la mudiyanum.
4. **Dual SQLite Schema Sync:** `packages/server/src/db/schema.ts` change panna `packages/server/src/db/index.ts`-la irukkira inline `CREATE TABLE` DDL + `ensureColumnMigrations()` rendume update pannanum.
5. **Docs Self-Maintenance:** Pudhu routes, tables, env vars, or scripts add panna root `AGENTS.md`, package `AGENTS.md`, or `docs/ai/*.md` update pannanum.

```mermaid
flowchart LR
    Edit["1. Scoped Code Edit"] --> Sync["2. Sync Types / DDL / Docs"]
    Sync --> Bound["3. pnpm check:boundaries"]
    Bound --> Verify["4. pnpm verify:agent"]
    Verify --> Build["5. pnpm build (if prod CLI affected)"]
    Build --> PR["6. Open Clean Pull Request"]
```

### Practice: Step-by-Step Verification Before Commit

Only `@padai/server` edit panningana full repo test run panna theva illa:

```powershell
# Step 1: Boundary & dependency drift check
pnpm check:boundaries

# Step 2: Changed packages-ku automatic typecheck + tests
pnpm verify:agent

# Step 3: Full verification venum na (e.g. before PR)
pnpm verify:agent --all
```

> [!TIP]
> Production CLI (`node bin/padai.mjs start`) test panringana, code edit panna aprom `pnpm build` run panna marandhuradheenga — illana `packages/server/dist` and `packages/web/dist` old code-aye serve pannum!

---

## 2. Pull Request Checklist

PR raise panradhukku munadi idha quick-aa tick pannikonga:

- [ ] `pnpm check:boundaries` pass aagudhu (0 cross-workspace imports, 0 version drift).
- [ ] `pnpm verify:agent --all` pass aagudhu (both `@padai/server` and `@padai/web` typecheck + Vitest green).
- [ ] Server tests ellame `PADAI_HOME` & `PADAI_DB_PATH` isolate panni irukku (real `~/.padai/padai.db` touch aagala).
- [ ] UI changes ellame 4 themes (`dark`, `light`, `abyss`, `paper`) la clean-aa render aagudhu (no hard-coded colors).
- [ ] Secret files (`~/.padai/.secret.key`, `.env`, API keys) edhuvum commit aagala.

---

## 3. Common Issues & Troubleshooting

### Issue 1: Windows PowerShell 5.1-la `&&` Error Varudhu

- **Symptom:** `pnpm build && pnpm start` run panna `The token '&&' is not a valid statement separator` error varudhu.
- **Cause:** Windows PowerShell 5.1 bash-style `&&` / `||` operators-a support pannadhu.
- **Fix:** Semicolon (`;`) + `$?` use pannunga:
  ```powershell
  pnpm build; if ($?) { pnpm start }
  ```

### Issue 2: Vite Dev UI (`:5173`) Open Aagudhu, Aana API Calls Fail Aagudhu

- **Symptom:** Workspaces/Agents load aagumbodhu `QueryErrorState` or `ECONNREFUSED 127.0.0.1:4173` varudhu.
- **Cause:** `packages/web` (`:5173`) `/api/*` & `/ws*` requests-a `127.0.0.1:4173`-ku proxy pannum. `@padai/server` run aagala na proxy fail aagum.
- **Fix:** Root-la `pnpm dev` run pannunga (server + web rendu-me parallel-aa start aagum), illana separate terminal-la `pnpm dev:server` start pannunga.

### Issue 3: Server Import Error `ERR_MODULE_NOT_FOUND`

- **Symptom:** New file create panni import panna runtime or Vitest-la module not found varudhu.
- **Cause:** `packages/server/src/**`-la `.ts` file-a import pannumbodhu `.js` suffix miss panniruppinga.
- **Fix:** Relative import-a `.js`-la end pannunga (`import { foo } from './foo.js'`).

### Issue 4: Agent Reply `[Offline Workspace Assist — No BYOK Key Configured]` Varudhu

- **Symptom:** Chat prompt anuppuna live Claude/Gemini/OpenAI response varama offline inspect message varudhu.
- **Cause:** Chosen agent provider-kum சரி, fallback providers-kum சரி valid vault key or env var (`ANTHROPIC_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`/`GEMINI_API_KEY`, `OPENAI_API_KEY`) set aagala (or `~/.padai/.secret.key` corrupt/deleted aagi `decryptSecret` fail aayirukkum).
- **Fix:** `/keys` page-ku poi key verify & save pannunga. `.secret.key` change aayirundha old vault rows-a delete panni keys-a re-enter pannunga.

### Issue 5: Built-in Seed Updates UI-la Reflect Aagala

- **Symptom:** `packages/server/src/db/seed.ts`-la existing built-in skill/agent/prompt text update panninaalum `pnpm db:seed` adha update pannala.
- **Cause:** `ensureSeedData()` `.onConflictDoNothing()` use pannudhu — idhu pudhu rows mattum dhaan insert pannum, existing rows-a modify pannadhu.
- **Fix:** Development-la test database (`~/.padai/padai.db`) delete panni fresh-aa `pnpm db:seed` run pannunga, illana SQLite-la antha specific row-a update/delete pannunga.

### Issue 6: `Path escapes workspace root` Error

- **Symptom:** File preview or `read_file` / `propose_file_edit` tool call `Path escapes workspace root` error tharudhu.
- **Cause:** `resolveSafeWorkspacePath` security guard workspace `rootPath`-ku veliya irukkira files-a (`../`) access panna vidaadhu.
- **Fix:** Relative paths always target workspace root-kulla irukkira maari path pass pannunga.

### Issue 7: `better-sqlite3` Native Binding Error

- **Symptom:** `pnpm install` or server start-la native `.node` binding error varudhu.
- **Cause:** Node version mismatch (non-LTS Node lacking prebuilts without Visual Studio C++ Build Tools) or build scripts skipped during install.
- **Fix:** Node 22+ LTS active-aa irukka-nu check panni rebuild pannunga:
  ```powershell
  node -v
  pnpm rebuild better-sqlite3
  ```

---

## 4. Known Debt & `[Needs Verification]` Notes

Codebase inspect pannumbodhu identify pannina current technical gaps & verification items:

> [!NOTE]
> **[Needs Verification] — Known Limitations & Backlog**
> 1. **Terminal Resize No-Op (`node-pty` illa):** `packages/server/src/services/terminal.ts` standard `node:child_process` (`spawn`) use panradhala `{ type: 'resize' }` WebSocket events ignore aagudhu (`terminal.ts:48-50`). True terminal resizing-ku `node-pty` integration theva.
> 2. **Unused `@modelcontextprotocol/sdk`:** `packages/server/package.json`-la `@modelcontextprotocol/sdk` (`^1.8.0`) listed-aa irukku, aana `packages/server/src/**`-la engayum import pannala (future MCP capability-kaga reserve pannirukku).
> 3. **No CI / Docker Setup:** Repository-la currently GitHub Actions workflows (`.github/workflows/`) or `Dockerfile` / `docker-compose.yml` illa. Deploy & checks manual-aa `pnpm verify:agent` / `pnpm build` moolama nadakkudhu.
> 4. **DB Migrations & Frontend Tests:** `db/index.ts` ippo `ensureColumnMigrations` (`PRAGMA table_info` + `ALTER TABLE ADD COLUMN`) run pannudhu; frontend-la `packages/web/src/__tests__/{app,i18n}.test.ts` Vitest suites active-aa irukku.
> 5. **Architecture Backlog (`docs/ai/gotchas-and-ops.md`):** Shared `@padai/shared` types extraction, >400-line files split (`WorkspaceCommandCenter.tsx`, `orchestrator.ts`, `scanner.ts`, etc.), and `cli-banner.ts` unification with `bin/padai.mjs`.

---

> [English](../en/04-CONTRIBUTING-AND-TROUBLESHOOTING.md) | **Tanglish** | [தமிழ்](../ta/04-CONTRIBUTING-AND-TROUBLESHOOTING.md) · [← Previous: API & Data Reference](./03-API-AND-DATA-REFERENCE.md) | Next
