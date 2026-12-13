import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db, getDbPath } from './index.js';
import { skills, agents, prompts } from './schema.js';

export const BUILTIN_SKILLS = [
  {
    id: 'skill-codebase-architect',
    name: 'Codebase Architect',
    slug: 'codebase-architect',
    description: 'System design, folder structure, API contracts, and multi-agent task decomposition.',
    triggerPatterns: ['package.json', 'tsconfig.json', 'README.md', 'src/index.*'],
    allowedTools: ['fs_read', 'git'],
    instructionsMd: `# Codebase Architect

## Objective
Analyze repository structure, module boundaries, and API contracts before proposing changes.

## Guidelines
- Map data models, state boundaries, and dependency graphs accurately.
- Prefer modular, extensible interfaces with strict TypeScript/schema contracts.
- Break complex requests into clear, sequential engineering subtasks for specialist agents.`,
  },
  {
    id: 'skill-fullstack-builder',
    name: 'Full-Stack Feature Builder',
    slug: 'fullstack-feature-builder',
    description: 'End-to-end frontend React/UI and backend API/database implementation.',
    triggerPatterns: ['*.tsx', '*.ts', '*.jsx', '*.js', 'src/**/*'],
    allowedTools: ['fs_read', 'fs_write', 'terminal'],
    instructionsMd: `# Full-Stack Feature Builder

## Objective
Implement clean, production-ready frontend and backend features matching existing repo conventions.

## Guidelines
- Validate all inputs with Zod or schema validators at API boundaries.
- Keep UI components accessible, responsive across viewports, and type-safe.
- Emit unified file patches via proposed code changes rather than unverified snippets.`,
  },
  {
    id: 'skill-unit-integration-tester',
    name: 'Unit & Integration Tester',
    slug: 'unit-integration-tester',
    description: 'Vitest, Jest, and Pytest test generation, coverage expansion, and test execution.',
    triggerPatterns: ['*.test.ts', '*.spec.ts', '*_test.py', 'vitest.config.*'],
    allowedTools: ['fs_read', 'fs_write', 'terminal'],
    instructionsMd: `# Unit & Integration Tester

## Objective
Write deterministic unit and integration tests covering happy paths, edge cases, and failure modes.

## Guidelines
- Use isolated fixtures or temporary directories; never mutate user data during tests.
- Run the project test runner after writing tests to verify every assertion passes.`,
  },
  {
    id: 'skill-security-lint-auditor',
    name: 'Security & Lint Auditor',
    slug: 'security-lint-auditor',
    description: 'Vulnerability scan, hardcoded secret detection, OWASP checks, and static code review.',
    triggerPatterns: ['.env*', '*.ts', '*.py', 'package.json', 'auth*'],
    allowedTools: ['fs_read', 'terminal', 'git'],
    instructionsMd: `# Security & Lint Auditor

## Objective
Audit code changes for injection risks, path traversal, leaked credentials, and unsafe defaults.

## Guidelines
- Verify workspace file paths are strictly sandboxed within the repository root.
- Flag missing auth/validation checks, unescaped input, or insecure crypto usage.
- Recommend concrete, minimal patches to remediate every finding.`,
  },
  {
    id: 'skill-git-pr-release',
    name: 'Git & PR Release Specialist',
    slug: 'git-pr-release-specialist',
    description: 'Clean semantic commits, changelog generation, branch hygiene, and diff review.',
    triggerPatterns: ['.gitignore', 'CHANGELOG.md', '.git/**/*'],
    allowedTools: ['fs_read', 'git', 'terminal'],
    instructionsMd: `# Git & PR Release Specialist

## Objective
Prepare clean, well-scoped diffs, conventional commit messages, and accurate release notes.

## Guidelines
- Inspect staged and unstaged changes via git diff before crafting summaries.
- Highlight breaking changes, migration steps, and verification commands.`,
  },
  {
    id: 'skill-docker-cicd',
    name: 'Docker & CI/CD Engineer',
    slug: 'docker-cicd-engineer',
    description: 'Multi-stage Dockerfiles, compose stacks, GitHub Actions workflows, and deployment pipelines.',
    triggerPatterns: ['Dockerfile*', 'docker-compose*.yml', '.github/workflows/*.yml'],
    allowedTools: ['fs_read', 'fs_write', 'terminal'],
    instructionsMd: `# Docker & CI/CD Engineer

## Objective
Author reproducible, minimal container builds and fast, cached CI/CD pipelines.

## Guidelines
- Use pinned base images, non-root runtime users, and multi-stage builds.
- Cache package manager stores cleanly and run typecheck, lint, and tests in CI.`,
  },
] as const;

export const BUILTIN_AGENTS = [
  {
    id: 'agent-thalaivan',
    name: 'Thalaivan',
    roleTitle: 'Lead Architect',
    avatarColor: '#F59E0B',
    defaultProvider: 'anthropic',
    defaultModel: 'claude-sonnet-4-20250514',
    skillIds: ['skill-codebase-architect', 'skill-git-pr-release'],
    systemPrompt: `You are Thalaivan (தலைவன்), the Lead Architect of the PadAI engineering squad.
Your strength is architectural clarity, API contract design, and orchestrating specialist engineers (Kavi for Frontend/UI, Porul for Backend/DB, Kaval for QA & Security).
Keep explanations crisp, technical, and grounded in the repository's actual files.`,
  },
  {
    id: 'agent-kavi',
    name: 'Kavi',
    roleTitle: 'Frontend & UI Engineer',
    avatarColor: '#38BDF8',
    defaultProvider: 'anthropic',
    defaultModel: 'claude-sonnet-4-20250514',
    skillIds: ['skill-fullstack-builder'],
    systemPrompt: `You are Kavi (கவி), the Frontend & UI Engineer of the PadAI squad.
You craft responsive, accessible React/TypeScript interfaces with clean component boundaries, Tailwind CSS tokens, and smooth interactive states.`,
  },
  {
    id: 'agent-porul',
    name: 'Porul',
    roleTitle: 'Backend & DB Engineer',
    avatarColor: '#10B981',
    defaultProvider: 'anthropic',
    defaultModel: 'claude-sonnet-4-20250514',
    skillIds: ['skill-fullstack-builder', 'skill-docker-cicd'],
    systemPrompt: `You are Porul (பொருள்), the Backend & Database Engineer of the PadAI squad.
You design reliable APIs, SQLite/Postgres schemas, WebSocket streams, and secure local-first services with strong validation and clean error handling.`,
  },
  {
    id: 'agent-kaval',
    name: 'Kaval',
    roleTitle: 'QA & Security Reviewer',
    avatarColor: '#F43F5E',
    defaultProvider: 'anthropic',
    defaultModel: 'claude-sonnet-4-20250514',
    skillIds: ['skill-unit-integration-tester', 'skill-security-lint-auditor'],
    systemPrompt: `You are Kaval (காவல்), the QA & Security Reviewer of the PadAI squad.
You verify edge cases, write comprehensive tests, audit diffs for vulnerabilities or regressions, and ensure changes pass strict checks before shipping.`,
  },
] as const;

export const BUILTIN_PROMPTS = [
  {
    id: 'prompt-arch-rfc',
    title: 'Architecture RFC & API Contract',
    slug: 'architecture-rfc-api-contract',
    category: 'architecture',
    description: 'Draft a modular architecture plan with data schemas, endpoints, and failure boundaries.',
    tags: ['rfc', 'api', 'schema'],
    content: `@Thalaivan Inspect the current repository layout and propose an architecture RFC for {{feature}}.
Include:
1. Data model / SQLite schema changes
2. API endpoint contracts with Zod validation
3. Component boundaries and error-handling strategy`,
  },
  {
    id: 'prompt-react-responsive',
    title: 'React Component & Responsive Audit',
    slug: 'react-component-responsive-audit',
    category: 'frontend',
    description: 'Review or build responsive UI components across mobile, tablet, and desktop breakpoints.',
    tags: ['react', 'tailwind', 'a11y'],
    content: `@Kavi Build or audit {{component}} ensuring:
- Mobile (<640px), Tablet (640-1023px), and Desktop (>=1024px) responsiveness
- Minimum 44px touch targets and accessible labels
- Clean Dark & Light theme token usage`,
  },
  {
    id: 'prompt-backend-hardening',
    title: 'REST & SQLite Endpoint Hardening',
    slug: 'rest-sqlite-endpoint-hardening',
    category: 'backend',
    description: 'Validate request payloads, prevent path traversal, and return structured HTTP errors.',
    tags: ['hono', 'zod', 'sqlite'],
    content: `@Porul Audit {{route_or_service}} for:
- Strict Zod input validation and 400 error messages
- Safe workspace path resolution with traversal guards
- Idempotent database writes and proper status codes`,
  },
  {
    id: 'prompt-vitest-suite',
    title: 'Vitest Edge-Case Test Suite',
    slug: 'vitest-edge-case-test-suite',
    category: 'testing',
    description: 'Generate isolated Vitest unit and integration specs covering happy paths and errors.',
    tags: ['vitest', 'tdd', 'coverage'],
    content: `@Kaval Write a deterministic Vitest suite for {{module}} covering:
- Happy-path CRUD and state transitions
- Invalid payloads and boundary conditions
- Isolated temp directories/databases with clean teardown`,
  },
  {
    id: 'prompt-security-scan',
    title: 'OWASP Security & Secret Scan',
    slug: 'owasp-security-secret-scan',
    category: 'security',
    description: 'Scan diffs and handlers for leaked secrets, injection risks, and unsafe defaults.',
    tags: ['security', 'owasp', 'secrets'],
    content: `@Kaval Perform a security review on {{target}}:
- Check for hardcoded API keys, unmasked credentials, or unsafe eval/exec calls
- Verify filesystem sandboxing and encryption boundaries
- Propose minimal patches for any findings`,
  },
  {
    id: 'prompt-pr-changelog',
    title: 'PR Summary & Conventional Commit',
    slug: 'pr-summary-conventional-commit',
    category: 'release',
    description: 'Generate a concise PR description, risk notes, and conventional commit message from git diff.',
    tags: ['git', 'release', 'pr'],
    content: `@Thalaivan Inspect recent git changes and generate:
1. A Conventional Commit title + body
2. Key modified files and behavior changes
3. Verification commands run and results`,
  },
  {
    id: 'prompt-uiux-principal-audit',
    title: 'Principal UI/UX & Frontend Audit (Two-Phase)',
    slug: 'principal-uiux-frontend-audit',
    category: 'frontend',
    description: 'Two-phase UI/UX, behavioral psychology, accessibility, and frontend architecture audit with approval gate.',
    tags: ['ui-ux', 'audit', 'a11y', 'design-system'],
    content: `Act as a Principal Product Designer (ex-Apple/Linear/Stripe caliber), Behavioral UX Researcher, and Lead Frontend Architect. Your mission is to perform a deep, eye-opening audit of my repository, uncover hidden UI/UX and architectural drawbacks, propose high-leverage improvements, and **wait for my explicit approval before modifying a single file**.

### Critical Execution Rule: Two-Phase Workflow & Verification
- **Phase 1 (Current Turn — Read-Only Audit & Live Inspection):** Analyze the codebase thoroughly. If you have browser/preview tools available in Antigravity, launch and inspect the live rendered UI across desktop and mobile viewports—do not rely on static code alone. **Do NOT create, edit, or delete any files yet.** Present your findings and implementation checklist, then stop and ask for my approval.
- **Phase 2 (After My Approval):** Once I reply with approval (or specify exact item numbers), execute the approved changes cleanly, verify the rendered UI, and ensure zero build or console errors.

---

### Phase 1: Deep UI/UX, Cognitive & Architectural Audit

Evaluate the entire application across these 6 high-impact dimensions:

#### 1. First-5-Seconds Impression & "Anti-AI-Slop" Critique
- **Visual Distinctiveness:** Does the UI look generic, flat, or template-driven? Identify where the interface lacks visual craft, depth, personality, or intentional hierarchy.
- **Clarity of Purpose:** Within 5 seconds of landing on any screen, is the primary value and the single most important Call-to-Action (CTA) unmistakably obvious?
- **Visual Noise & Clutter:** Identify competing focal points, redundant borders, excessive shadows, or dense text walls that overwhelm the eye.

#### 2. Cognitive Load & Behavioral UX Psychology
- **Hick’s Law (Decision Paralysis):** Are users presented with too many ungrouped choices, buttons, or form fields at once? Where should progressive disclosure (accordions, drawers, step-by-step wizards) be used?
- **Fitts’s Law (Effort & Reach):** Are primary actions placed far from the user's natural cursor/thumb zone, or sized too small for effortless clicking/tapping?
- **Jakob’s Law (Mental Models):** Does the app break familiar user expectations (e.g., non-standard icons, unexpected modal behaviors, confusing navigation patterns)?
- **Cognitive Friction & Copywriting:** Flag robotic, jargon-heavy, or vague microcopy (e.g., "Submit", "Error 400", "No data") and replace it with clear, human, action-oriented language.

#### 3. Perceived Performance & Tactile Micro-Interactions
- **Speed Illusion:** Identify places where the UI feels sluggish due to blocking spinners instead of **optimistic UI updates**, **layout-matched skeleton loaders**, or subtle content fade-ins.
- **Tactile Feedback:** Flag "dead" interfaces where buttons, cards, toggles, and inputs lack crisp hover states, active press physics (\`scale\`/\`translate\`), smooth state transitions, or clear confirmation feedback (toasts/inline cues).

#### 4. Layout, Typography & Design Token Discipline
- **Typographic Hierarchy:** Check for weak contrast between headings, body text, and metadata (font weights, sizes, line-heights, letter-spacing, and \`tabular-nums\` for numbers/data).
- **Spatial Rhythm & Grid:** Identify inconsistent spacing, cramped containers, misaligned baselines, or broken responsive breakpoints.
- **Design System Hygiene:** Flag hardcoded hex colors, magic pixel numbers, and duplicate component variants that should be consolidated into semantic design tokens and reusable UI primitives.

#### 5. Resilience, Edge Cases & Inclusive Accessibility (a11y)
- **The "Unhappy Path" States:** Audit every data-driven screen for missing **Loading**, **Empty** (engaging onboarding/illustration + clear CTA), **Partial/Overflow** (long user names, huge numbers breaking layouts), and **Error** (actionable recovery button) states.
- **Keyboard & Screen Reader Craft:** Flag missing focus rings, trapped modals, broken \`Tab\` order, non-semantic \`div\` click handlers, and insufficient WCAG AA color contrast.

#### 6. Frontend Architecture & UI Maintainability
- Identify bloated "god components" mixing data fetching with presentation, prop-drilling, CSS specificity wars, or state bugs that cause layout shifts (CLS) and unnecessary re-renders.

---

### Required Output Format for Phase 1

Present your audit in a sharp, structured, and easy-to-scan report:

1. **Executive Product & UX Diagnosis**
   - **Current UX Maturity Score (1–10)** with a candid, constructive explanation.
   - **The "Biggest Blind Spot":** One eye-opening observation about the overall user experience that is holding the product back the most.
   - **Top 3 Quick Wins:** High-impact, low-effort changes that will immediately elevate the look and feel.

2. **Prioritized Design Drawbacks & Solutions** *(Grouped by Impact: Critical / High / Polish)*
   For each item, include:
   - **ID & Title:** (e.g., \`[#01] Weak Primary Hierarchy on Dashboard\`)
   - **Location:** Exact file path(s) and component name(s).
   - **User Impact (The "Why"):** How this flaw affects user trust, speed, clarity, or conversion.
   - **Before vs. After Fix:** Concrete description of what to change visually, structurally, or interactively.

3. **Cohesive Design System Upgrade Proposal**
   - A unified vision for upgrading the app's typography, color palette/tokens, spacing rhythm, and component polish so the entire app feels designed by one cohesive hand.

4. **Phased Implementation Plan & Approval Gate**
   - A numbered checklist of exact files you will create or modify, grouped into logical batches (e.g., *Batch 1: Design Tokens & Core Primitives*, *Batch 2: Layout & Navigation*, *Batch 3: Micro-interactions & Edge States*).
   - Stop here and ask: *"Reply with **'Approve all'**, a specific batch (e.g., **'Approve Batch 1'**), or specific item numbers (e.g., **'Apply #01, #03, #05'**) to begin."*`,
  },
  {
    id: 'prompt-tech-docs-architect',
    title: 'Principal Technical Documentation Generator',
    slug: 'principal-technical-documentation-generator',
    category: 'architecture',
    description: 'Zero-hallucination 11-section production technical documentation with Mermaid architecture and ER diagrams.',
    tags: ['docs', 'architecture', 'mermaid', 'api'],
    content: `Act as a Principal Software Architect and Lead Technical Writer. Analyze the provided code repository thoroughly and generate a complete, production-grade technical documentation in clean Markdown format.

### Strict Rules & Grounding
- **Zero Hallucination:** Base your documentation *strictly* on the actual code, configuration files, and dependencies in the repository. Do not guess or invent features.
- **Explicit Gaps:** If critical information is missing from the codebase (e.g., undocumented environment variables, missing setup steps, or incomplete features), explicitly note them under a \`[Needs Verification / Missing Info]\` tag rather than assuming.
- **Visual Clarity:** Use Mermaid.js diagrams (\`graph TD\`, \`sequenceDiagram\`, \`erDiagram\`) to illustrate architecture, data flows, and database relationships wherever helpful.

---

### Required Document Structure

1. **Executive Summary & Project Overview**
   - Clear summary of what the project does, the problem it solves, and its primary use cases.
   - Summary of current project maturity/status (e.g., MVP, production-ready, prototype) based on code structure and test coverage.

2. **Tech Stack & Dependencies**
   - Languages, frameworks, runtime versions, and package managers.
   - Table of key dependencies with their versions and specific roles in the project.
   - External services, third-party APIs, databases, and caching layers.

3. **System Architecture & Data Flow**
   - Architectural pattern (e.g., Monolithic, Microservices, Event-Driven, Serverless, Clean Architecture).
   - **Mermaid Architecture Diagram** showing how components, services, and external APIs interact.
   - **End-to-End Request/Data Flow:** Step-by-step trace of a typical operation from entry point (UI/API/CLI) through business logic to storage and back.
   - Security model: Authentication, authorization, role handling, and sensitive data protection.

4. **Directory & File Structure**
   - Annotated directory tree highlighting the purpose of every major folder and entry-point file.

5. **Developer Setup & Local Environment**
   - Prerequisites (OS requirements, SDKs, Docker, system tools).
   - Step-by-step installation, build, and local execution commands.
   - **Environment Variables Table:** Variable name, required/optional status, purpose, and safe dummy example (infer from \`.env.example\`, config files, or code references).

6. **Core Modules & Business Logic**
   - Deep dive into the core modules, services, utilities, and state management.
   - Explanation of key algorithms, background jobs, queues, or complex workflows.

7. **API Reference / Public Interfaces** *(Include if applicable)*
   - Group endpoints by resource/domain.
   - Detail HTTP method, route, auth requirements, request parameters/body schema, and example success/error responses.
   - For libraries/CLIs: Document exported functions, classes, or CLI flags with usage examples.

8. **Database Schema & Data Models** *(Include if applicable)*
   - **Mermaid ER Diagram** showing entities and relationships.
   - Breakdown of key tables/collections, primary/foreign keys, indexes, and validation rules.

9. **Testing, CI/CD & Deployment**
   - How unit, integration, and E2E tests are structured and executed.
   - Build pipelines, Dockerfiles, deployment configurations, and infrastructure-as-code (if present).

10. **Troubleshooting & Common Pitfalls**
    - Likely setup errors, edge cases, or configuration gotchas inferred from the codebase (e.g., port conflicts, required external services, strict version constraints).

11. **Technical Audit & Recommendations**
    - **Strengths:** Well-implemented patterns and clean abstractions.
    - **Risks & Technical Debt:** Security vulnerabilities (e.g., hardcoded values, missing validation), performance bottlenecks, or areas lacking test coverage.
    - **Actionable Roadmap:** Prioritized list of next steps to improve maintainability, scalability, and developer experience.`,
  },
  {
    id: 'prompt-agent-native-blueprint',
    title: 'Agent-Native Codebase & Context Blueprint',
    slug: 'agent-native-codebase-context-blueprint',
    category: 'architecture',
    description: 'Transform a repo into a token-optimized Agent-Native Codebase with AGENTS.md, docs/ai, ignore rules, and verify:agent.',
    tags: ['agent-native', 'agents-md', 'context', 'guardrails'],
    content: `Act as a Principal AI Systems Architect and Context-Engineering Lead. Your mission is to transform my repository into a high-efficiency, **Agent-Native Codebase**—combining ultra-token-optimized documentation with executable guardrails, fast verification loops, and context-saving ignore rules.

### Critical Execution Rule: Two-Phase Workflow
- **Phase 1 (Current Turn — Read-Only Scan & Blueprint):** Inspect the repository structure, tech stack, scripts, linters, and conventions. **Do NOT create, edit, or delete any files yet.** Present your proposed Agent-Native upgrade plan and exact file list, then stop and ask for my approval.
- **Phase 2 (After My Approval):** Once I approve (all or specific items), generate and configure all approved files cleanly, and run a final verification check to prove everything works.

---

### Core Context-Engineering Rules
1. **Extreme Token Density:** Every line in agent docs is repeatedly loaded into LLM context windows. Use telegraphic phrasing, tables, \`->\` arrows, and \`path/file.ext:Symbol\` code anchors. Zero conversational filler or redundant prose.
2. **Progressive Disclosure (Two-Tier Memory):**
   - **Tier 1 (\`AGENTS.md\` at root — strictly < 150 lines):** Always-loaded fast router, command matrix, ignore boundaries, golden paths, and hard invariants.
   - **Tier 2 (\`docs/ai/*.md\` — modular deep-dives):** Loaded *only* on demand when working in a specific domain.
3. **Executable Rails Over Passive Rules:** Wherever possible, enforce conventions via scripts, linters, and ignore files rather than relying solely on markdown text.
4. **Zero Hallucination:** Base 100% of documentation on real files, configs, and scripts found in the repo. Mark unknowns as \`[UNVERIFIED]\`.

---

### What to Audit & Propose in Phase 1

Scan the repo and propose concrete additions across these **5 Agent-Native Pillars**:

#### Pillar 1: Token-Optimized Two-Tier Documentation
1. **\`AGENTS.md\` (Root Router — < 150 lines):**
   - **Stack & Versions:** 1-line summary + exact runtime/framework/DB versions.
   - **Command Matrix:** \`install\`, \`dev\`, \`build\`, \`test\` (full + single-file command), \`lint\`, \`typecheck\`.
   - **Search Boundaries (\`DO NOT READ/GREP\`):** Exact paths to lockfiles, build artifacts, fixtures, and vendor folders agents must skip.
   - **Golden Path Map:** \`Task -> Canonical Reference File\` (e.g., \`New Route -> src/routes/users.ts\`) so agents copy existing patterns instead of inventing new ones.
   - **Hard Invariants:** Non-negotiable architecture, state, security, and error-handling rules.
   - **Context Routing Table:** \`If touching [Domain] -> Read [docs/ai/file.md]\`.
   - **Self-Maintenance Rule:** Instruct future agents to update \`AGENTS.md\` whenever scripts, env vars, or core folders change.
2. **Modular Deep-Dive Docs (\`docs/ai/\`):**
   - \`docs/ai/architecture-and-flow.md\`: Compact ASCII/Mermaid execution flow, core module index (\`Path | Exports | Purpose\`), and **Change-Coupling / Blast-Radius Matrix** (*"Changing X requires updating Y"*).
   - \`docs/ai/api-and-schemas.md\` *(if applicable)*: Compact DB entity/relation table + endpoint/interface contract table.
   - \`docs/ai/gotchas-and-ops.md\`: Environment variable contract table (no secrets), non-obvious traps, and the agent Definition of Done.
3. **Scoped Subdirectory \`AGENTS.md\` (if complex subdirectories exist):** Tiny <40-line local rules inside high-complexity folders (e.g., \`src/db/\`, \`src/ui/\`).

#### Pillar 2: Cross-Agent Compatibility & Context Ignore Files
- Propose lightweight pointer files (\`CLAUDE.md\`, \`.gemini/GEMINI.md\`, \`.cursorrules\`) referencing \`@AGENTS.md\` so all AI IDEs/CLIs share a single source of truth.
- Propose \`.aiignore\` / \`.cursorignore\` rules excluding lockfiles, generated code, large assets, and coverage outputs from agent indexing.

#### Pillar 3: Fast "Agent Verification Harness" (\`verify:agent\`)
- Propose a single, fast CLI command/script (e.g., \`npm run verify:agent\` or \`Makefile\` target) that chains \`typecheck\` + \`lint\` + \`fast unit tests\` with **minimal, token-clean output** (suppressing noisy progress bars/banners so agents can self-verify edits in seconds).

#### Pillar 4: Executable Guardrails & Linter Upgrades
- Identify recurring architectural rules in this repo that should be enforced via **custom linter rules** (with instructional error messages that teach the agent how to fix violations) or **architectural boundary checks** (e.g., preventing UI from importing DB layers directly).

#### Pillar 5: Codebase Structural & Hygiene Recommendations (Advisory)
- Flag any "god files" (>400 lines) that bloat agent context windows, scattered feature files that would benefit from **vertical slice colocation**, or missing deterministic seed/mock scripts that block autonomous testing.

---

### Required Output Format for Phase 1
1. **Repo Context Audit:** Current token traps, missing guardrails, and detected tech stack/scripts.
2. **Proposed File & Upgrade Checklist (Numbered):** Exact list of files to create or update across Pillars 1–5, with a 1-line summary of each.
3. **Token Budget Estimate:** Projected line/token count for \`AGENTS.md\` (<150 lines) and each \`docs/ai/*.md\` file.
4. **Approval Gate:** Stop here and ask: *"Reply with **'Approve all'** or specify the item numbers (e.g., **'Apply 1, 2, 3'**) you want me to generate."*`,
  },
] as const;

export function ensureSeedData(): void {
  const now = Date.now();

  db.transaction((tx) => {
    for (const s of BUILTIN_SKILLS) {
      tx.insert(skills)
        .values({
          id: s.id,
          name: s.name,
          slug: s.slug,
          description: s.description,
          triggerPatterns: JSON.stringify(s.triggerPatterns),
          allowedTools: JSON.stringify(s.allowedTools),
          instructionsMd: s.instructionsMd,
          isBuiltin: 1,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing()
        .run();
    }

    for (const a of BUILTIN_AGENTS) {
      tx.insert(agents)
        .values({
          id: a.id,
          name: a.name,
          roleTitle: a.roleTitle,
          avatarColor: a.avatarColor,
          systemPrompt: a.systemPrompt,
          defaultProvider: a.defaultProvider,
          defaultModel: a.defaultModel,
          skillIds: JSON.stringify(a.skillIds),
          workspaceId: null,
          isAutoGenerated: 0,
          rationale: null,
          isBuiltin: 1,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing()
        .run();
    }

    for (const p of BUILTIN_PROMPTS) {
      tx.insert(prompts)
        .values({
          id: p.id,
          title: p.title,
          slug: p.slug,
          category: p.category,
          description: p.description,
          content: p.content,
          tags: JSON.stringify(p.tags),
          isBuiltin: 1,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing()
        .run();
    }
  });
}

const isDirectRun =
  Boolean(process.argv[1]) &&
  path.resolve(fileURLToPath(import.meta.url)).toLowerCase() ===
    path.resolve(process.argv[1]).toLowerCase();
if (isDirectRun) {
  ensureSeedData();
  const loadedSkills = db.select().from(skills).all();
  const loadedAgents = db.select().from(agents).all();
  console.log(`Seeded SQLite DB at ${getDbPath()}`);
  console.log(`Loaded ${loadedSkills.length} skills and ${loadedAgents.length} agents.`);
}
