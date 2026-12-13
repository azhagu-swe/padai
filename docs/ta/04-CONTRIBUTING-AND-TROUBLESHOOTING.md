> **Navigation:** [English](../en/04-CONTRIBUTING-AND-TROUBLESHOOTING.md) | [Tanglish](../tanglish/04-CONTRIBUTING-AND-TROUBLESHOOTING.md) | **தமிழ்**
>
> **Chapters:** [Previous: 03 API & Data Reference](./03-API-AND-DATA-REFERENCE.md) | Next: —

---

# PadAI (படை) — பங்களிப்பு மற்றும் சிக்கல் தீர்வு (Contributing & Troubleshooting)

நீங்கள் PadAI-இல் புதிய வசதிகளைச் சேர்க்க விரும்பினாலோ அல்லது ஏதேனும் சிக்கல்களைச் சந்தித்தாலோ, இந்தக் கையேடு சரியான வழிகாட்டியாக இருக்கும்.

---

## 1. பங்களிப்பு வழிகாட்டி (Contributing — Theory & Practice)

### 1.1 Golden Path Map (புதிய வசதி சேர்க்கும் போது எங்கே தொடங்க வேண்டும்?)

| நீங்கள் மாற்ற விரும்புவது | பார்க்க வேண்டிய முதன்மைக் கோப்புகள் (Canonical Anchors) |
| :--- | :--- |
| புதிய REST Route | `packages/server/src/routes/prompts.ts` (மாதிரி) + `packages/server/src/app.ts`-இல் mount |
| DB Table / Column | `packages/server/src/db/schema.ts` + `packages/server/src/db/index.ts` (inline `CREATE TABLE` DDL & `ensureColumnMigrations`) |
| Built-in Seed Data | `packages/server/src/db/seed.ts` (`ensureSeedData`, `BUILTIN_*`) |
| AI Provider / Model | `packages/server/src/services/ai-providers.ts` (`PROVIDER_CATALOG`) |
| Agent Tool / Handoff | `packages/server/src/services/orchestrator.ts` (`runOrchestration`) |
| WebSocket Server Event | `packages/server/src/services/ws-hub.ts` (`WsServerEvent`) + `WorkspaceCommandCenter.tsx` |
| புதிய UI Page / Route | `packages/web/src/App.tsx` + `packages/web/src/components/AppShell.tsx` + `QuickSwitcherModal.tsx` |
| Server Integration Test | `packages/server/src/__tests__/server.test.ts` |

### 1.2 Cross-Workspace Coupling விதிகள் (Theory)

PadAI monorepo-இல் இரண்டு packages தனித்தனியாக (Isolated) இயங்குகின்றன. எனவே ஒரு package-இல் செய்யும் மாற்றம் மற்றொன்றை உடைக்காமல் இருக்க இந்த விதிகளைப் பின்பற்றவும்:

1. **Direct Cross-Imports கூடாது:** `packages/web` உள்ளே `../../server/...` என import செய்யக் கூடாது.
2. **Manual Contract Sync:** Server route payloads, `MessageArtifact`, மற்றும் `WsServerEvent` வடிவங்களை மாற்றினால், `packages/web/src/types/padai.ts` மற்றும் `packages/web/src/lib/api.ts`-ஐயும் சேர்த்துப் புதுப்பிக்கவும்.
3. **ESM `.js` Suffix:** `packages/server/src/**` கோப்புகளில் relative import-கள் `.js`-இல் முடிய வேண்டும்.
4. **File System Security:** User workspace கோப்புகளைப் படிக்கவோ எழுதவோ எப்போதும் `packages/server/src/services/workspace-fs.ts:resolveSafeWorkspacePath` மட்டுமே பயன்படுத்தவும்.

### 1.3 Pull Request & Verification Workflow (Practice)

```mermaid
flowchart LR
    A["Code மாற்றம்"] --> B["Typecheck & Tests (pnpm verify:agent)"]
    B --> C["Boundary Check (pnpm check:boundaries)"]
    C --> D{"Docs / AGENTS.md தேவையா?"}
    D -->|ஆம்| E["docs/ai/*.md & AGENTS.md புதுப்பிப்பு"]
    D -->|இல்லை| F["Production Build சரிபார்ப்பு (pnpm build)"]
    E --> F
    F --> G["Commit & Pull Request Ready"]
```

#### Definition of Done (DoD) சரிபார்ப்புப் பட்டியல்

Pull Request அனுப்பும் முன் PowerShell-இல் கீழ்க்காணும் commands அனைத்தும் exit code `0` உடன் வெற்றிகரமாக முடிவதை உறுதி செய்யுங்கள்:

```powershell
pnpm verify:agent
if ($?) { pnpm check:boundaries }
```

நீங்கள் frontend மற்றும் backend இரண்டையும் மாற்றினால்:

```powershell
pnpm verify:agent --all
if ($?) { pnpm build }
```

---

## 2. சிக்கல் தீர்வுக் கையேடு (Troubleshooting Playbook)

### சிக்கல் 1: Dev mode (`:5173`) UI திறக்கிறது, ஆனால் API Calls தோல்வியடைகின்றன

- **காரணம்:** `packages/web` (Vite `:5173`) `/api/*` மற்றும் `/ws*` request-களை `127.0.0.1:4173`-க்கு proxy செய்கிறது. `@padai/server` இயங்காமல் இருக்கலாம்.
- **தீர்வு:** தனி terminal-இல் `pnpm dev:server` இயக்கவும், அல்லது இரண்டையும் சேர்த்து `pnpm dev` மூலம் தொடங்கவும்.

### சிக்கல் 2: `pnpm start` இயக்கும் போது பழைய UI வருகிறது அல்லது 404 காட்டுகிறது

- **காரணம்:** `bin/padai.mjs start` compiled `packages/server/dist/` மற்றும் `packages/web/dist/` கோப்புகளைப் பயன்படுத்துகிறது. Code மாற்றிய பிறகு build செய்யாமல் விட்டிருக்கலாம்.
- **தீர்வு:**
  ```powershell
  pnpm build
  if ($?) { pnpm start }
  ```

### சிக்கல் 3: புதிய DB column சேர்த்த பிறகு `no such column` error வருகிறது

- **காரணம்:** `packages/server/src/db/schema.ts`-இல் மட்டும் column சேர்த்துவிட்டு, `packages/server/src/db/index.ts`-இல் உள்ள inline `CREATE TABLE` DDL மற்றும் `ensureColumnMigrations()` ஆகியவற்றை update செய்யாமல் விட்டிருக்கலாம்.
- **தீர்வு:** `db/index.ts` DDL மற்றும் `ensureColumnMigrations()` இரண்டையும் update செய்யவும் (`PRAGMA table_info` + `ALTER TABLE ADD COLUMN` startup-இல் பழைய DB-களையும் தானாகப் புதுப்பிக்கும்).

### சிக்கல் 4: Built-in Skills / Agents / Prompts மாற்றங்கள் `pnpm db:seed` பிறகும் தெரியவில்லை

- **காரணம்:** `ensureSeedData()` (`packages/server/src/db/seed.ts`) `.onConflictDoNothing()` பயன்படுத்துகிறது. எனவே ஏற்கனவே SQLite-இல் உள்ள rows overwrite ஆகாது.
- **தீர்வு:** புதிய rows தானாகச் சேரும்; ஏற்கனவே உள்ள built-in row-வை மாற்ற வேண்டுமென்றால் SQLite-இல் அந்த row-வை நீக்கிவிட்டு `pnpm db:seed` இயக்கவும்.

### சிக்கல் 5: Server tests இயக்கும் போது `~/.padai/padai.db` தரவு பாதிக்கப்படுகிறது

- **காரணம்:** Test file-இல் `app.ts` import செய்வதற்கு முன்பே `PADAI_HOME` & `PADAI_DB_PATH` set செய்யப்படவில்லை.
- **தீர்வு:** Test file-இன் முதல் வரிகளிலேயே temporary directory-க்கு `process.env.PADAI_HOME` மற்றும் `process.env.PADAI_DB_PATH` set செய்து, அதன் பிறகு `await import('../app.js')` பயன்படுத்தவும்.

### சிக்கல் 6: `ERR_MODULE_NOT_FOUND` (Server build அல்லது `pnpm start` போது)

- **காரணம்:** `packages/server/src/**`-இல் ஒரு relative import-இல் `.js` extension விடுபட்டுள்ளது (TypeScript `NodeNext` விதி).
- **தீர்வு:** `import { ... } from './my-file.js'` என `.js` extension சேர்த்து `pnpm --filter @padai/server build` இயக்கவும்.

### சிக்கல் 7: Chat-இல் AI பதிலுக்குப் பதிலாக `[Offline Workspace Assist]` வருகிறது

- **காரணம்:** அந்த Agent-இன் provider-க்கு (`anthropic`, `google`, `openai`, `ollama`) BYOK Vault-இலோ அல்லது environment variables-இலோ valid key இல்லை (அல்லது `.secret.key` மாறிவிட்டதால் key decrypt ஆகவில்லை).
- **தீர்வு:** `/keys` (BYOK Vault) பக்கத்தில் key-ஐ மீண்டும் உள்ளிட்டு **Verify & Save** செய்யவும், அல்லது `ANTHROPIC_API_KEY` / `GEMINI_API_KEY` / `OPENAI_API_KEY` set செய்யவும்.

### சிக்கல் 8: Windows PowerShell-இல் command chaining (`&&` / `||`) error தருகிறது

- **காரணம்:** Windows PowerShell 5.1-இல் Bash-இன் `&&` மற்றும் `||` operators கிடையாது.
- **தீர்வு:** `;` மற்றும் `if ($?) { ... }` பயன்படுத்தவும்:
  ```powershell
  pnpm --filter @padai/server typecheck; if ($?) { pnpm --filter @padai/server test }
  ```

### சிக்கல் 9: Live Terminal-இல் window அளவை மாற்றினால் (`resize`) columns மாறவில்லை `[Needs Verification]`

- **காரணம்:** `packages/server/src/services/terminal.ts` (`line 48`)-இல் `resize` message தற்போது no-op ஆக உள்ளது (`node-pty` இன்னும் ஒருங்கிணைக்கப்படவில்லை).
- **தீர்வு:** Terminal-இல் output wrap ஆகாமல் இருக்க, Inspector Panel அகலத்தைத் தேவையான அளவு வைத்துக்கொண்டு commands இயக்கவும்; `node-pty` support எதிர்காலத்தில் சேர்க்கப்படும் `[Needs Verification]`.

---

## 3. [Needs Verification] — அறியப்பட்ட வரம்புகள் & எதிர்காலத் திட்டங்கள்

> [!NOTE]
> கீழ்க்காணும் அம்சங்கள் `docs/ai/gotchas-and-ops.md` மற்றும் தற்போதைய codebase-இன் அடிப்படையில் எதிர்கால மேம்பாட்டிற்காகக் குறிக்கப்பட்டுள்ளன `[Needs Verification]`:
> 1. **Shared Types Package:** `packages/web/src/types/padai.ts` மற்றும் server types-ஐ ஒரு `@padai/shared` package-ஆகப் பிரித்தல்.
> 2. **Large File Refactoring:** `WorkspaceCommandCenter.tsx`, `orchestrator.ts`, `scanner.ts`, `SkillsPage.tsx`, `AgentsPage.tsx`, `WorkspaceInitPage.tsx`, `AppShell.tsx`, `ByokPage.tsx` ஆகிய பெரிய கோப்புகளைச் சிறிய modules-ஆகப் பிரித்தல்.
> 3. **Terminal PTY Resize:** `node-pty` வழியாக உண்மையான terminal resize ஆதரவு சேர்த்தல்.
> 4. **MCP Integration:** `packages/server/package.json`-இல் உள்ள `@modelcontextprotocol/sdk` dependency-ஐப் பயன்படுத்துதல் அல்லது சுத்தம் செய்தல்.
> 5. **CI/CD & Containerization:** GitHub Actions CI workflow மற்றும் `Dockerfile` / `.env.example` சேர்த்தல்.
