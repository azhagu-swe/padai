# `@padai/web` — Agent Guide

React 19 SPA providing workspace onboarding, squad command center, Monaco-free diff/file viewer, `xterm.js` terminal, and CRUD catalogs.

## Stack & Entrypoints

- **Stack:** Vite 6, React 19, TypeScript (`Bundler`), Tailwind CSS v4 (`src/index.css`), React Router v7, TanStack Query v5, Zustand v5, `@xterm/xterm`.
- **Entrypoints:**
  - DOM mount: `packages/web/src/main.tsx`
  - Router shell: `packages/web/src/App.tsx:App`
  - Vite & `/api`, `/ws` proxy: `packages/web/vite.config.mjs`

## Filtered Commands

```powershell
pnpm --filter @padai/web typecheck
pnpm --filter @padai/web build
pnpm --filter @padai/web dev
pnpm --filter @padai/web preview
```

> Vitest suites live under `packages/web/src/__tests__/` (`app.test.ts`, `i18n.test.ts`); run via `pnpm --filter @padai/web test` or `pnpm verify:agent`.

## Golden Path Map

| Task | Canonical Anchor |
| :--- | :--- |
| New route / page | `packages/web/src/App.tsx` + `src/pages/PromptsPage.tsx` |
| API client method | `packages/web/src/lib/api.ts:api` (`@/types/padai` types) |
| Global UI state | `packages/web/src/store/useAppStore.ts:useAppStore` |
| Modal / Confirm / Toast | `packages/web/src/components/ui/{Modal,ConfirmDialog,Toast}.tsx` |
| Sidebar / Shell layout | `packages/web/src/components/AppShell.tsx:AppShell` |
| Stage 2 Bootstrapper | `src/pages/WorkspaceSetupPage.tsx` + `src/components/workspace/{ModeAExistingView,ModeBGreenfieldView,SuggestedSquadGrid}.tsx` |
| Workspace chat / WS | `packages/web/src/pages/WorkspaceCommandCenter.tsx` |
| Interactive Diff / Terminal | `src/components/DiffCard.tsx`, `src/components/TerminalCard.tsx`, `WebTerminal.tsx` |

## Local Gotchas & Blast Radius

- **Dev Proxy Dependency:** `vite.config.mjs` runs on `:5173` and proxies `/api/*` and `/ws*` to `127.0.0.1:4173`. Dev UI fails API calls unless `@padai/server` is running on `:4173`.
- **Manual Type Mirroring:** `@padai/web` cannot import `@padai/server` source directly. `src/types/padai.ts` manually mirrors server shapes (`ProviderId`, `Workspace`, `Skill`, `Agent`, `PromptTemplate`, `MessageArtifact`).
- **Path Alias:** Always use `@/` (`./src/*`) configured in `tsconfig.json` & `vite.config.mjs`.
- **God Components (> 400 lines):** `WorkspaceCommandCenter.tsx`, `SkillsPage.tsx`, `AgentsPage.tsx`, `WorkspaceInitPage.tsx`, `AppShell.tsx`, `ByokPage.tsx` — inspect outlines/slices rather than full reads.
- **Blast Radius:** `packages/server/src/app.ts` serves `packages/web/dist` when `PADAI_WEB_DIST` is set or `NODE_ENV=production`; changing `dist/` output breaks `bin/padai.mjs start`.
