import { generateObject, type LanguageModelV1 } from 'ai';
import { z } from 'zod';
import {
  createLanguageModel,
  getFirstActiveCredential,
  PROVIDER_CATALOG,
} from './ai-providers.js';
import {
  buildSuggestedAgentsFromProfile,
  type RepoProfile,
  type SuggestedAgent,
} from './scanner.js';

export interface GreenfieldDocFile {
  path: string;
  content: string;
  summary: string;
}

export interface GreenfieldDocBundle {
  files: GreenfieldDocFile[];
  suggestedAgents: SuggestedAgent[];
}

export interface GreenfieldInput {
  workspaceName: string;
  projectName: string;
  projectGoal: string;
  preferredStack?: string;
  targetUsers?: string;
}

const REQUIRED_DOC_PATHS = [
  'docs/PRD.md',
  'docs/ARCHITECTURE.md',
  'docs/ROADMAP.md',
  'AGENTS.md',
] as const;

function parsePreferredStackProfile(preferredStack?: string): RepoProfile {
  const raw = (preferredStack || '').toLowerCase();
  const languages: string[] = [];
  const frameworks: string[] = [];
  const databases: string[] = [];
  const testRunners: string[] = [];

  if (/\b(ts|typescript)\b/.test(raw) || !raw.trim()) languages.push('TypeScript');
  if (/\b(python|py|fastapi|django|flask|pytest)\b/.test(raw)) languages.push('Python');
  if (/\b(go|golang)\b/.test(raw)) languages.push('Go');
  if (/\b(rust|cargo)\b/.test(raw)) languages.push('Rust');

  if (/\breact\b/.test(raw)) frameworks.push('React');
  if (/\bnext(\.js|js)?\b/.test(raw)) frameworks.push('Next.js');
  if (/\bvue\b/.test(raw)) frameworks.push('Vue');
  if (/\bsvelte\b/.test(raw)) frameworks.push('Svelte');
  if (/\btailwind\b/.test(raw)) frameworks.push('Tailwind CSS');
  if (/\bhono\b/.test(raw)) frameworks.push('Hono');
  if (/\bexpress\b/.test(raw)) frameworks.push('Express');
  if (/\bfastify\b/.test(raw)) frameworks.push('Fastify');
  if (/\bnest(js)?\b/.test(raw)) frameworks.push('NestJS');
  if (/\bfastapi\b/.test(raw)) frameworks.push('FastAPI');
  if (/\bdjango\b/.test(raw)) frameworks.push('Django');
  if (/\bflask\b/.test(raw)) frameworks.push('Flask');

  if (/\bdrizzle\b/.test(raw)) databases.push('Drizzle ORM');
  if (/\bprisma\b/.test(raw)) databases.push('Prisma');
  if (/\bsqlite\b/.test(raw)) databases.push('SQLite');
  if (/\bpostgres(ql)?\b/.test(raw)) databases.push('PostgreSQL');

  if (/\bvitest\b/.test(raw)) testRunners.push('Vitest');
  if (/\bjest\b/.test(raw)) testRunners.push('Jest');
  if (/\bplaywright\b/.test(raw)) testRunners.push('Playwright');
  if (/\bpytest\b/.test(raw)) testRunners.push('Pytest');

  const detectedFiles: string[] = [];
  if (/\bdocker\b/.test(raw)) detectedFiles.push('Dockerfile');

  return {
    mode: 'greenfield',
    languages,
    frameworks,
    databases,
    testRunners,
    packageManager: raw.includes('pnpm')
      ? 'pnpm'
      : raw.includes('yarn')
        ? 'yarn'
        : raw.includes('bun')
          ? 'bun'
          : raw.includes('pip') || languages.includes('Python')
            ? 'pip'
            : raw.includes('cargo') || languages.includes('Rust')
              ? 'cargo'
              : languages.includes('Go')
                ? 'go'
                : 'pnpm',
    hasExistingAgentDocs: false,
    detectedFiles,
  };
}

function buildDeterministicTemplates(
  input: GreenfieldInput,
  profile: RepoProfile,
): GreenfieldDocFile[] {
  const name = input.projectName.trim() || input.workspaceName;
  const goal = input.projectGoal.trim();
  const stack =
    input.preferredStack?.trim() || 'TypeScript, React, Node.js, SQLite (adjust as needed)';
  const users = input.targetUsers?.trim() || 'Developers and end users seeking a reliable workflow';

  return [
    {
      path: 'docs/PRD.md',
      summary: `Product Requirements Document for ${name}`,
      content: `# ${name} — Product Requirements Document

## 1. Problem Statement
${goal}

## 2. Target Users & Personas
- **Primary Audience:** ${users}
- **Key Pain Points:** Needs a fast, maintainable, well-tested solution with clear workflows and minimal setup friction.

## 3. MVP Functional Requirements
- [ ] Core domain workflow implementing: ${goal}
- [ ] Clean configuration and input validation at all boundaries
- [ ] Automated test coverage for primary user journeys and failure states
- [ ] Clear documentation and reproducible local dev commands

## 4. Non-Goals (MVP)
- Over-engineered multi-tenant enterprise features prior to validating core utility
- Unnecessary third-party runtime dependencies where standard library suffices
`,
    },
    {
      path: 'docs/ARCHITECTURE.md',
      summary: `System architecture and boundaries for ${name}`,
      content: `# ${name} — Architecture Overview

## 1. Proposed Tech Stack
- **Stack:** ${stack}
- **Package Manager:** ${profile.packageManager}

## 2. Proposed Directory Layout
\`\`\`text
.
├── docs/               # PRD, Architecture, and Roadmap
├── src/                # Core application source
│   ├── routes/         # Transport / API handlers
│   ├── services/       # Pure business logic
│   └── db/             # Persistence & migrations
├── tests/              # Unit & integration tests
└── AGENTS.md           # Agent conventions & verification commands
\`\`\`

## 3. Data Model & API Boundaries
- Validate all external inputs at transport boundaries before calling service logic.
- Keep persistence schema changes explicit and idempotent.
- Isolate side effects behind small, testable service interfaces.
`,
    },
    {
      path: 'docs/ROADMAP.md',
      summary: `Phased implementation roadmap for ${name}`,
      content: `# ${name} — Implementation Roadmap

## Phase 1: Core Setup
- [ ] Initialize project manifest, TypeScript/linter config, and test runner
- [ ] Set up foundational directory structure and health check / smoke test
- [ ] Configure CI or local verification script

## Phase 2: MVP Features
- [ ] Implement core data model and persistence layer
- [ ] Build primary API endpoints and user-facing flows for: ${goal}
- [ ] Add boundary validation and structured error handling

## Phase 3: Testing & Polish
- [ ] Add unit and integration tests for happy paths and edge cases
- [ ] Audit security, accessibility, and performance
- [ ] Finalize README and release checklist
`,
    },
    {
      path: 'AGENTS.md',
      summary: `Repository conventions and PadAI squad rules for ${name}`,
      content: `# ${name} — Agent Collaboration Guide

## Project Summary
${goal}

## Stack & Conventions
- **Target Stack:** ${stack}
- **Package Manager:** ${profile.packageManager}
- Keep modules small, single-purpose, and strictly typed.
- Validate untrusted input at API/CLI boundaries; never write outside workspace root.

## Verification Commands
- Run typecheck and tests before completing any feature or bugfix.
- Update \`docs/ARCHITECTURE.md\` and \`docs/ROADMAP.md\` as milestones ship.
`,
    },
  ];
}

const greenfieldLlmSchema = z.object({
  files: z
    .array(
      z.object({
        path: z.enum(REQUIRED_DOC_PATHS),
        content: z.string().min(20),
        summary: z.string().min(5),
      }),
    )
    .min(1),
  agents: z
    .array(
      z.object({
        slug: z.string().min(1),
        rationale: z.string().min(1),
        systemPrompt: z.string().min(1),
      }),
    )
    .optional(),
});

export async function generateGreenfieldBundle(
  input: GreenfieldInput,
  options?: { modelOverride?: LanguageModelV1 },
): Promise<GreenfieldDocBundle> {
  const profile = parsePreferredStackProfile(input.preferredStack);
  const templateFiles = buildDeterministicTemplates(input, profile);
  let suggestedAgents = buildSuggestedAgentsFromProfile(profile, input.projectName, {
    includeStarterFullstack: true,
    hasInfra: profile.detectedFiles.length > 0,
  });

  const model =
    options?.modelOverride ??
    (() => {
      const cred = getFirstActiveCredential();
      if (!cred) return null;
      const modelId = cred.defaultModel || PROVIDER_CATALOG[cred.provider].defaultModel;
      return createLanguageModel(cred.provider, modelId, cred.secret, cred.baseUrl);
    })();

  if (!model) {
    return { files: templateFiles, suggestedAgents };
  }

  try {
    const { object } = await generateObject({
      model,
      schema: greenfieldLlmSchema,
      abortSignal: AbortSignal.timeout(20_000),
      prompt: `You are bootstrapping a greenfield software project inside PadAI.
Generate 4 crisp, practical Markdown files (${REQUIRED_DOC_PATHS.join(', ')}) tailored to the user's project, and optionally refine the starter squad agents' rationale and systemPrompt.

Project Name: ${input.projectName}
Project Goal: ${input.projectGoal}
Preferred Stack: ${input.preferredStack || 'Not specified (propose sensible modern defaults)'}
Target Users: ${input.targetUsers || 'Not specified'}

Base Starter Agents:
${JSON.stringify(
  suggestedAgents.map((a) => ({ slug: a.slug, name: a.name, role: a.role })),
  null,
  2,
)}`,
    });

    const llmFileMap = new Map<string, GreenfieldDocFile>(object.files.map((f) => [f.path, f]));
    const mergedFiles = templateFiles.map((fallback) => llmFileMap.get(fallback.path) ?? fallback);

    if (object.agents?.length) {
      const refinedMap = new Map(object.agents.map((a) => [a.slug, a]));
      suggestedAgents = suggestedAgents.map((agent) => {
        const match = refinedMap.get(agent.slug);
        return match
          ? {
              ...agent,
              rationale: match.rationale.trim() || agent.rationale,
              systemPrompt: match.systemPrompt.trim() || agent.systemPrompt,
            }
          : agent;
      });
    }

    return { files: mergedFiles, suggestedAgents };
  } catch {
    return { files: templateFiles, suggestedAgents };
  }
}
