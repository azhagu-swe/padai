# PadAI (படை) — Monorepo Agent Guide

Local-first BYOK multi-agent engineering workspace (`pnpm` workspaces, TypeScript strict ESM).

## Workspace Topology

| Path | Name | Type | Stack | Primary Responsibility |
| :--- | :--- | :--- | :--- | :--- |
| `bin/padai.mjs` | `padai` | CLI Bin | Node 22+ ESM | Launches prod server (`PADAI_WEB_DIST`) or `seed` |
| `packages/server` | `@padai/server` | App/API | Hono, `ws`, Drizzle, `better-sqlite3`, Vercel AI SDK `ai` | REST + WS API, SQLite state, AES-256-GCM BYOK vault, orchestrator, PTY shell |
| `packages/web` | `@padai/web` | App/SPA | React 19, Vite, Tailwind v4, TanStack Query, Zustand, `xterm.js` | Command center UI, file tree, diff/terminal gates, catalogs |

- Root shared config: `tsconfig.base.json`; root script tools: `scripts/verify-agent.mjs`, `scripts/check-boundaries.mjs`.

## Internal Dependency & Runtime Graph

```text
bin/padai.mjs ──(imports compiled dist/)──> packages/server/dist/{index,db/seed}.js
packages/web (vite :5173) ──(dev proxy /api,/ws)──> packages/server (:4173)
packages/server (prod) ──(PADAI_WEB_DIST static)──> packages/web/dist/
packages/web/src/types/padai.ts ──(manual type mirror)──> packages/server/src/{db/schema.ts,services/orchestrator.ts}
packages/server/src/app.ts & routes/* ──(shared DB/FS core; high blast radius)
```

## Filtered Command Matrix (Scope First)

| Scope | Action | Command |
| :--- | :--- | :--- |
| Changed pkgs | Fast agent harness | `pnpm verify:agent` (or `pnpm verify:agent --all`) |
| Boundaries & SEO | Cross-pkg & SEO/JSON-LD check | `pnpm check:boundaries` \| `pnpm verify:seo` |
| `@padai/server` | Dev / Build / Typecheck | `pnpm --filter @padai/server dev` \| `build` \| `typecheck` |
| `@padai/server` | Tests / Seed DB | `pnpm --filter @padai/server test` \| `pnpm db:seed` |
| `@padai/server` | Single test filter | `pnpm --filter @padai/server test -- -t "<test name>"` |
| `@padai/web` | Dev / Build / Typecheck | `pnpm --filter @padai/web dev` \| `build` \| `typecheck` |
| Docs site (`docs/`) | Dev / Build / Preview | `pnpm docs:dev` \| `docs:build` \| `docs:preview` |
| Full stack prod | Build + Run CLI | `pnpm build` then `pnpm start` (`node bin/padai.mjs start --port 4173`) |

> Never run `pnpm -r test` or full-repo `pnpm build` when editing only one workspace; use `pnpm verify:agent` or `pnpm --filter <pkg> ...`.

## Global Search Boundaries (`DO NOT READ / GREP`)

- `pnpm-lock.yaml` (~109 KB), `node_modules/`, `packages/*/dist/`, `packages/web/tsconfig.tsbuildinfo`
- User runtime state: `~/.padai/padai.db*`, `~/.padai/.secret.key` (never log or expose secrets)
- `docs/TECHNICAL_DOCUMENTATION.md` unless full architecture prose is explicitly needed (prefer `docs/ai/*`)

## Cross-Workspace Invariants

1. **Workspace Isolation:** Never import relative paths across workspaces (`packages/web` -> `../../server/...` or vice versa). Extract shared contracts only if adding an explicit workspace package.
2. **Manual Contract Sync:** `@padai/server` route payloads and `MessageArtifact`/`WsServerEvent` shapes are mirrored in `packages/web/src/types/padai.ts` & `packages/web/src/lib/api.ts`. Update both together.
3. **ESM `.js` Specifiers (Server):** `packages/server` uses `module: "NodeNext"`; relative TS imports in `packages/server/src/**` MUST end in `.js`.
4. **Test DB Isolation:** Always isolate tests via `process.env.PADAI_HOME` & `process.env.PADAI_DB_PATH` before importing server modules so `~/.padai/padai.db` is never touched.
5. **Windows PowerShell Shell:** Root commands run on Windows PowerShell 5.1; avoid `&&`/`||` chaining—use `;` with `if ($?) { ... }`.
6. **Workspace Security:** Server FS read/write MUST go through `packages/server/src/services/workspace-fs.ts:resolveSafeWorkspacePath`.

## Routing Table

- Working in `packages/server/**` -> Read `packages/server/AGENTS.md`
- Working in `packages/web/**` -> Read `packages/web/AGENTS.md`
- Changing schema, API payloads, WS events, or orchestrator -> Read `docs/ai/api-and-schemas.md` + `docs/ai/architecture-and-flow.md`
- Env vars, local ports (`4173`/`5173`), Windows PTY, or DoD -> Read `docs/ai/gotchas-and-ops.md`

## Self-Maintenance Rule

- Update root `AGENTS.md`, package `AGENTS.md`, or `docs/ai/*.md` whenever adding/removing workspaces, routes, DB tables, env vars, or package scripts. Keep root `AGENTS.md` `< 150` lines and package `AGENTS.md` `< 80` lines.
