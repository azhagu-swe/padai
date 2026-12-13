import fs from 'node:fs';
import path from 'node:path';
import { generateObject, type LanguageModelV1 } from 'ai';
import { z } from 'zod';
import {
  createLanguageModel,
  getFirstActiveCredential,
  PROVIDER_CATALOG,
} from './ai-providers.js';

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

export interface RepoScanResult {
  rootPath: string;
  repoName: string;
  techStack: string[];
  recommendedAgentIds: string[];
  recommendedSkillIds: string[];
  detectedFiles: string[];
  profile: RepoProfile;
  suggestedAgents: SuggestedAgent[];
  summary: {
    hasGit: boolean;
    fileCount: number;
    topDirs: string[];
    packageManager: string | null;
  };
}

const ALWAYS_IGNORE_DIRS = new Set([
  '.git',
  '.padai',
  'node_modules',
  'dist',
  'build',
  '.next',
  '.venv',
  'venv',
  '__pycache__',
  'target',
  '.turbo',
]);

const ALWAYS_IGNORE_FILES = new Set(['.ds_store', 'thumbs.db']);
const METADATA_ONLY_FILES = new Set(['.gitignore', '.gitkeep', '.aiignore', '.cursorignore']);
const AGENT_DOC_FILES = ['AGENTS.md', 'CLAUDE.md', '.cursorrules'] as const;

const TEST_FILE_RE = /\.(test|spec)\.[jt]sx?$|_test\.py$|_test\.go$/;
const FRONTEND_FILE_RE = /\.(tsx|jsx|css|scss|vue|svelte)$/;
const FASTAPI_RE = /fastapi/i;
const DJANGO_RE = /django/i;
const FLASK_RE = /flask/i;
const PYTEST_RE = /pytest/i;

function safeReadJson(filePath: string): Record<string, unknown> | null {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function safeReadText(filePath: string): string {
  try {
    return fs.readFileSync(filePath, 'utf8');
  } catch {
    return '';
  }
}

function hasDep(
  deps: Record<string, unknown> | null,
  devDeps: Record<string, unknown> | null,
  name: string,
): boolean {
  return Boolean((deps && name in deps) || (devDeps && name in devDeps));
}

interface IgnoreRule {
  dirOnly: boolean;
  anchored: boolean;
  hasSlash: boolean;
  regex: RegExp;
}

function compileIgnorePatterns(rootPath: string): IgnoreRule[] {
  const rules: IgnoreRule[] = [];
  for (const filename of ['.gitignore', '.aiignore']) {
    const raw = safeReadText(path.join(rootPath, filename));
    if (!raw) continue;
    for (const rawLine of raw.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#') || line.startsWith('!')) continue;
      const dirOnly = line.endsWith('/');
      let pattern = dirOnly ? line.slice(0, -1) : line;
      const anchored = pattern.startsWith('/');
      if (anchored) pattern = pattern.slice(1);
      if (!pattern) continue;
      const hasSlash = pattern.includes('/');
      const escaped = pattern
        .replace(/[.+^${}()|[\]\\]/g, '\\$&')
        .replace(/\*\*/g, '.__GLOBSTAR__.')
        .replace(/\*/g, '[^/]*')
        .replace(/\?/g, '[^/]')
        .replace(/\.__GLOBSTAR__\./g, '.*');
      const regex = anchored || hasSlash
        ? new RegExp(`^${escaped}(?:/.*)?$`)
        : new RegExp(`(?:^|/)${escaped}(?:/.*)?$`);
      rules.push({ dirOnly, anchored, hasSlash, regex });
    }
  }
  return rules;
}

function isIgnoredByRules(relPath: string, isDir: boolean, rules: IgnoreRule[]): boolean {
  for (const rule of rules) {
    if (rule.dirOnly && !isDir && !relPath.includes('/')) continue;
    if (rule.regex.test(relPath)) return true;
  }
  return false;
}

interface WalkSummary {
  fileCount: number;
  meaningfulFileCount: number;
  truncated: boolean;
  fileSet: Set<string>;
  topDirs: string[];
  pkgFiles: string[];
  workflowFiles: string[];
  hasTests: boolean;
  hasFrontend: boolean;
  detectedExtensions: Set<string>;
}

function walkShallow(rootPath: string, maxDepth = 3, maxFiles = 600): WalkSummary {
  let fileCount = 0;
  let meaningfulFileCount = 0;
  const fileSet = new Set<string>();
  const topDirs: string[] = [];
  const pkgFiles: string[] = [];
  const workflowFiles: string[] = [];
  const detectedExtensions = new Set<string>();
  const ignoreRules = compileIgnorePatterns(rootPath);
  let hasTests = false;
  let hasFrontend = false;
  let truncated = false;

  function visit(dir: string, depth: number) {
    if (fileCount >= maxFiles || depth > maxDepth) {
      if (fileCount >= maxFiles) truncated = true;
      return;
    }
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (fileCount >= maxFiles) {
        truncated = true;
        break;
      }
      const lowerName = entry.name.toLowerCase();
      if (entry.isDirectory() && ALWAYS_IGNORE_DIRS.has(entry.name)) continue;
      if (!entry.isDirectory() && ALWAYS_IGNORE_FILES.has(lowerName)) continue;

      const full = path.join(dir, entry.name);
      const rel = path.relative(rootPath, full).replace(/\\/g, '/');
      if (isIgnoredByRules(rel, entry.isDirectory(), ignoreRules)) continue;

      if (entry.isDirectory()) {
        if (depth === 0) topDirs.push(entry.name);
        visit(full, depth + 1);
      } else {
        fileCount++;
        if (!METADATA_ONLY_FILES.has(lowerName)) {
          meaningfulFileCount++;
        }
        fileSet.add(rel);
        const ext = path.extname(lowerName);
        if (ext) detectedExtensions.add(ext);
        if (entry.name === 'package.json') pkgFiles.push(rel);
        if (
          workflowFiles.length < 4 &&
          rel.startsWith('.github/workflows/') &&
          (entry.name.endsWith('.yml') || entry.name.endsWith('.yaml'))
        ) {
          workflowFiles.push(rel);
        }
        if (!hasTests && TEST_FILE_RE.test(rel)) hasTests = true;
        if (!hasFrontend && FRONTEND_FILE_RE.test(rel)) hasFrontend = true;
      }
    }
  }

  visit(rootPath, 0);
  return {
    fileCount,
    meaningfulFileCount,
    truncated,
    fileSet,
    topDirs,
    pkgFiles,
    workflowFiles,
    hasTests,
    hasFrontend,
    detectedExtensions,
  };
}

export function buildSuggestedAgentsFromProfile(
  profile: RepoProfile,
  projectLabel: string,
  extra?: { hasInfra?: boolean; includeStarterFullstack?: boolean },
): SuggestedAgent[] {
  const suggestions: SuggestedAgent[] = [];
  const stackSummary =
    [...profile.languages, ...profile.frameworks, ...profile.databases].join(', ') ||
    'this repository';

  suggestions.push({
    slug: 'thalaivan',
    name: 'Thalaivan',
    role: 'Lead Architect & Orchestrator',
    rationale: `Core squad orchestrator for ${projectLabel} (${stackSummary})`,
    systemPrompt: `You are Thalaivan, the Lead Architect & Orchestrator for ${projectLabel}. Coordinate specialist agents, enforce architectural boundaries across ${stackSummary}, and produce clear implementation plans grounded in actual files.`,
    recommendedSkillSlugs: ['codebase-architect', 'git-pr-release-specialist'],
    selectedByDefault: true,
  });

  suggestions.push({
    slug: 'kaval',
    name: 'Kaval',
    role: 'Security & Code Reviewer',
    rationale: 'Core security, input validation, and diff review baseline',
    systemPrompt: `You are Kaval, the Security & Code Reviewer for ${projectLabel}. Audit diffs for path traversal, secret exposure, SQL/command injection, missing validation, and regression risks before merge.`,
    recommendedSkillSlugs: ['security-lint-auditor', 'unit-integration-tester'],
    selectedByDefault: true,
  });

  const frontendFrameworks = profile.frameworks.filter((f) =>
    ['React', 'Next.js', 'Vue', 'Svelte', 'Tailwind CSS', 'Vite'].includes(f),
  );
  if (frontendFrameworks.length > 0 || extra?.includeStarterFullstack) {
    const label = frontendFrameworks.join(' + ') || 'Frontend UI';
    suggestions.push({
      slug: 'kavi-ui',
      name: 'Kavi UI',
      role: 'UI & Frontend Specialist',
      rationale: frontendFrameworks.length > 0 ? `Detected ${label}` : 'Starter UI specialist',
      systemPrompt: `You are Kavi UI, the UI & Frontend Specialist for ${projectLabel}. Build responsive, accessible interfaces using ${label} with clean component boundaries and minimal bundle bloat.`,
      recommendedSkillSlugs: ['fullstack-feature-builder'],
      selectedByDefault: true,
    });
  }

  const backendFrameworks = profile.frameworks.filter((f) =>
    ['Hono', 'Express', 'Fastify', 'NestJS', 'FastAPI', 'Django', 'Flask'].includes(f),
  );
  const backendLangs = profile.languages.filter((l) => ['Go', 'Rust', 'Python'].includes(l));
  if (backendFrameworks.length > 0 || backendLangs.length > 0 || extra?.includeStarterFullstack) {
    const label =
      [...backendFrameworks, ...backendLangs].join(' + ') || 'Backend API';
    suggestions.push({
      slug: 'porul-api',
      name: 'Porul API',
      role: 'API & Backend Architect',
      rationale:
        backendFrameworks.length > 0 || backendLangs.length > 0
          ? `Detected ${label}`
          : 'Starter API & backend architect',
      systemPrompt: `You are Porul API, the API & Backend Architect for ${projectLabel}. Design and harden routes, request validation, error handling, and service boundaries for ${label}.`,
      recommendedSkillSlugs: ['fullstack-feature-builder', 'codebase-architect'],
      selectedByDefault: true,
    });
  }

  if (profile.databases.length > 0) {
    const dbLabel = profile.databases.join(' + ');
    suggestions.push({
      slug: 'schema-guard',
      name: 'Schema Guard',
      role: 'Data & Schema Guard',
      rationale: `Detected ${dbLabel}`,
      systemPrompt: `You are Schema Guard for ${projectLabel}. Own ${dbLabel} schema design, safe idempotent migrations, query performance, and strict data integrity across persistence layers.`,
      recommendedSkillSlugs: ['fullstack-feature-builder', 'security-lint-auditor'],
      selectedByDefault: true,
    });
  }

  if (profile.testRunners.length > 0) {
    const testLabel = profile.testRunners.join(' + ');
    suggestions.push({
      slug: 'qa-sentinel',
      name: 'QA Sentinel',
      role: 'QA & Test Automation Engineer',
      rationale: `Detected ${testLabel}`,
      systemPrompt: `You are QA Sentinel for ${projectLabel}. Author deterministic unit, integration, and end-to-end tests using ${testLabel}, focusing on edge cases and regression prevention.`,
      recommendedSkillSlugs: ['unit-integration-tester'],
      selectedByDefault: true,
    });
  }

  const hasInfra =
    extra?.hasInfra ||
    profile.detectedFiles.some(
      (f) => f === 'Dockerfile' || f.startsWith('docker-compose') || f.startsWith('.github/workflows/'),
    );
  if (hasInfra) {
    suggestions.push({
      slug: 'release-ops',
      name: 'Release Ops',
      role: 'DevOps & Release Engineer',
      rationale: 'Detected Docker / CI workflow configuration',
      systemPrompt: `You are Release Ops for ${projectLabel}. Maintain reproducible container builds, CI pipelines, environment configuration, and safe release workflows.`,
      recommendedSkillSlugs: ['docker-cicd-engineer', 'git-pr-release-specialist'],
      selectedByDefault: true,
    });
  }

  return suggestions;
}

export function scanRepository(rootPath: string): RepoScanResult {
  const resolved = path.resolve(rootPath);
  let rootIsDir = false;
  try {
    rootIsDir = fs.statSync(resolved).isDirectory();
  } catch {
    rootIsDir = false;
  }
  if (!rootIsDir) {
    throw new Error(`Directory does not exist: ${resolved}`);
  }

  const repoName = path.basename(resolved);
  const languages = new Set<string>();
  const frameworks = new Set<string>();
  const databases = new Set<string>();
  const testRunners = new Set<string>();
  const stack = new Set<string>();
  const detectedFiles: string[] = [];
  const hasGit = fs.existsSync(path.join(resolved, '.git'));
  const walk = walkShallow(resolved);
  const { fileSet, topDirs, pkgFiles, workflowFiles, detectedExtensions } = walk;

  const checkFile = (rel: string, label?: string) => {
    if (fileSet.has(rel) || (walk.truncated && fs.existsSync(path.join(resolved, rel)))) {
      detectedFiles.push(rel);
      if (label) stack.add(label);
      return true;
    }
    return false;
  };

  let packageManager: RepoProfile['packageManager'] = 'unknown';
  if (checkFile('pnpm-lock.yaml') || checkFile('pnpm-workspace.yaml')) {
    packageManager = 'pnpm';
    stack.add('pnpm');
  } else if (checkFile('yarn.lock')) {
    packageManager = 'yarn';
  } else if (checkFile('package-lock.json')) {
    packageManager = 'npm';
  } else if (checkFile('bun.lockb') || checkFile('bun.lock')) {
    packageManager = 'bun';
  }

  let hasFrontend = walk.hasFrontend;
  let hasBackend = false;
  let hasTests = walk.hasTests;
  let hasInfra = false;

  for (const relPkg of pkgFiles) {
    detectedFiles.push(relPkg);
    const pkg = safeReadJson(path.join(resolved, relPkg));
    if (!pkg) continue;
    stack.add('Node.js');
    if (packageManager === 'unknown' && typeof pkg.packageManager === 'string') {
      const pmName = pkg.packageManager.split('@')[0];
      if (pmName === 'pnpm' || pmName === 'npm' || pmName === 'yarn' || pmName === 'bun') {
        packageManager = pmName;
      }
    }
    const deps =
      typeof pkg.dependencies === 'object' && pkg.dependencies
        ? (pkg.dependencies as Record<string, unknown>)
        : null;
    const devDeps =
      typeof pkg.devDependencies === 'object' && pkg.devDependencies
        ? (pkg.devDependencies as Record<string, unknown>)
        : null;

    if (hasDep(deps, devDeps, 'typescript')) {
      stack.add('TypeScript');
      languages.add('TypeScript');
    }
    if (hasDep(deps, devDeps, 'react')) {
      stack.add('React');
      frameworks.add('React');
      hasFrontend = true;
    }
    if (hasDep(deps, devDeps, 'next')) {
      stack.add('Next.js');
      frameworks.add('Next.js');
      hasFrontend = true;
      hasBackend = true;
    }
    if (hasDep(deps, devDeps, 'vue')) {
      stack.add('Vue');
      frameworks.add('Vue');
      hasFrontend = true;
    }
    if (hasDep(deps, devDeps, 'svelte')) {
      stack.add('Svelte');
      frameworks.add('Svelte');
      hasFrontend = true;
    }
    if (hasDep(deps, devDeps, 'vite')) {
      stack.add('Vite');
      frameworks.add('Vite');
      hasFrontend = true;
    }
    if (hasDep(deps, devDeps, 'tailwindcss') || hasDep(deps, devDeps, '@tailwindcss/vite')) {
      stack.add('Tailwind CSS');
      frameworks.add('Tailwind CSS');
      hasFrontend = true;
    }
    if (hasDep(deps, devDeps, 'hono')) {
      stack.add('Hono');
      frameworks.add('Hono');
      hasBackend = true;
    }
    if (hasDep(deps, devDeps, 'express')) {
      stack.add('Express');
      frameworks.add('Express');
      hasBackend = true;
    }
    if (hasDep(deps, devDeps, 'fastify')) {
      stack.add('Fastify');
      frameworks.add('Fastify');
      hasBackend = true;
    }
    if (hasDep(deps, devDeps, '@nestjs/core')) {
      stack.add('NestJS');
      frameworks.add('NestJS');
      hasBackend = true;
    }
    if (hasDep(deps, devDeps, 'drizzle-orm')) {
      stack.add('Drizzle ORM');
      databases.add('Drizzle ORM');
      hasBackend = true;
    }
    if (hasDep(deps, devDeps, 'prisma') || hasDep(deps, devDeps, '@prisma/client')) {
      stack.add('Prisma');
      databases.add('Prisma');
      hasBackend = true;
    }
    if (hasDep(deps, devDeps, 'better-sqlite3') || hasDep(deps, devDeps, 'sqlite3')) {
      stack.add('SQLite');
      databases.add('SQLite');
      hasBackend = true;
    }
    if (hasDep(deps, devDeps, 'pg') || hasDep(deps, devDeps, 'postgres')) {
      stack.add('PostgreSQL');
      databases.add('PostgreSQL');
      hasBackend = true;
    }
    if (hasDep(deps, devDeps, 'vitest')) {
      stack.add('Vitest');
      testRunners.add('Vitest');
      hasTests = true;
    }
    if (hasDep(deps, devDeps, 'jest')) {
      stack.add('Jest');
      testRunners.add('Jest');
      hasTests = true;
    }
    if (hasDep(deps, devDeps, '@playwright/test')) {
      stack.add('Playwright');
      testRunners.add('Playwright');
      hasTests = true;
    }
  }

  if (checkFile('tsconfig.json', 'TypeScript')) {
    languages.add('TypeScript');
  }
  if (detectedExtensions.has('.ts') || detectedExtensions.has('.tsx')) {
    languages.add('TypeScript');
  }
  if (
    (detectedExtensions.has('.js') ||
      detectedExtensions.has('.jsx') ||
      detectedExtensions.has('.mjs')) &&
    !languages.has('TypeScript')
  ) {
    languages.add('JavaScript');
  }

  // Python
  if (checkFile('pyproject.toml', 'Python') || checkFile('requirements.txt', 'Python')) {
    languages.add('Python');
    if (packageManager === 'unknown') packageManager = 'pip';
    hasBackend = true;
    const pyText =
      safeReadText(path.join(resolved, 'pyproject.toml')) +
      '\n' +
      safeReadText(path.join(resolved, 'requirements.txt'));
    if (FASTAPI_RE.test(pyText)) {
      stack.add('FastAPI');
      frameworks.add('FastAPI');
    }
    if (DJANGO_RE.test(pyText)) {
      stack.add('Django');
      frameworks.add('Django');
    }
    if (FLASK_RE.test(pyText)) {
      stack.add('Flask');
      frameworks.add('Flask');
    }
    if (PYTEST_RE.test(pyText)) {
      stack.add('Pytest');
      testRunners.add('Pytest');
      hasTests = true;
    }
  } else if (detectedExtensions.has('.py')) {
    languages.add('Python');
  }

  if (checkFile('go.mod', 'Go') || detectedExtensions.has('.go')) {
    languages.add('Go');
    if (packageManager === 'unknown' && fileSet.has('go.mod')) packageManager = 'go';
    hasBackend = true;
  }
  if (checkFile('Cargo.toml', 'Rust') || detectedExtensions.has('.rs')) {
    languages.add('Rust');
    if (packageManager === 'unknown' && fileSet.has('Cargo.toml')) packageManager = 'cargo';
    hasBackend = true;
  }

  if (checkFile('prisma/schema.prisma', 'Prisma')) {
    databases.add('Prisma');
    hasBackend = true;
  }
  if (
    checkFile('Dockerfile', 'Docker') ||
    checkFile('docker-compose.yml', 'Docker') ||
    checkFile('docker-compose.yaml', 'Docker')
  ) {
    hasInfra = true;
  }

  if (workflowFiles.length > 0) {
    stack.add('GitHub Actions');
    detectedFiles.push(...workflowFiles);
    hasInfra = true;
  }

  let hasExistingAgentDocs = false;
  for (const docName of AGENT_DOC_FILES) {
    if (checkFile(docName)) {
      hasExistingAgentDocs = true;
    }
  }

  const isGreenfield = walk.meaningfulFileCount === 0;
  const profile: RepoProfile = {
    mode: isGreenfield ? 'greenfield' : 'existing',
    languages: Array.from(languages),
    frameworks: Array.from(frameworks),
    databases: Array.from(databases),
    testRunners: Array.from(testRunners),
    packageManager,
    hasExistingAgentDocs,
    detectedFiles: Array.from(new Set(detectedFiles)).slice(0, 20),
  };

  const suggestedAgents = isGreenfield
    ? []
    : buildSuggestedAgentsFromProfile(profile, repoName, { hasInfra });

  // Legacy recommended IDs for backward compatibility with init/rescan
  const recommendedAgentIds = new Set<string>(['agent-thalaivan', 'agent-kaval']);
  if (hasFrontend) recommendedAgentIds.add('agent-kavi');
  if (hasBackend || hasInfra) recommendedAgentIds.add('agent-porul');
  if (!hasFrontend && !hasBackend) {
    recommendedAgentIds.add('agent-kavi');
    recommendedAgentIds.add('agent-porul');
  }

  const recommendedSkillIds = new Set<string>([
    'skill-codebase-architect',
    'skill-fullstack-builder',
    'skill-security-lint-auditor',
  ]);
  if (hasTests || stack.size > 0) recommendedSkillIds.add('skill-unit-integration-tester');
  if (hasGit) recommendedSkillIds.add('skill-git-pr-release');
  if (hasInfra) recommendedSkillIds.add('skill-docker-cicd');

  return {
    rootPath: resolved,
    repoName,
    techStack: Array.from(stack),
    recommendedAgentIds: Array.from(recommendedAgentIds),
    recommendedSkillIds: Array.from(recommendedSkillIds),
    detectedFiles: profile.detectedFiles,
    profile,
    suggestedAgents,
    summary: {
      hasGit,
      fileCount: walk.fileCount,
      topDirs: topDirs.slice(0, 12),
      packageManager: packageManager === 'unknown' ? null : packageManager,
    },
  };
}

const refinementResponseSchema = z.object({
  agents: z.array(
    z.object({
      slug: z.string().min(1),
      rationale: z.string().min(1),
      systemPrompt: z.string().min(1),
    }),
  ),
});

function readManifestSnippet(rootPath: string): string {
  const parts: string[] = [];
  for (const name of ['package.json', 'pyproject.toml', 'Cargo.toml', 'go.mod']) {
    const content = safeReadText(path.join(rootPath, name));
    if (content) {
      parts.push(`--- ${name} ---\n${content.slice(0, 1200)}`);
    }
  }
  return parts.join('\n\n').slice(0, 3000);
}

export async function scanWorkspace(
  rootPath: string,
  options?: { refineWithLlm?: boolean; modelOverride?: LanguageModelV1 },
): Promise<{ profile: RepoProfile; suggestedAgents: SuggestedAgent[]; scan: RepoScanResult }> {
  const scan = scanRepository(rootPath);
  let suggestedAgents = scan.suggestedAgents;

  if (scan.profile.mode === 'existing' && options?.refineWithLlm !== false && suggestedAgents.length > 0) {
    const model =
      options?.modelOverride ??
      (() => {
        const cred = getFirstActiveCredential();
        if (!cred) return null;
        const modelId = cred.defaultModel || PROVIDER_CATALOG[cred.provider].defaultModel;
        return createLanguageModel(cred.provider, modelId, cred.secret, cred.baseUrl);
      })();

    if (model) {
      try {
        const manifestSnippet = readManifestSnippet(scan.rootPath);
        const { object } = await generateObject({
          model,
          schema: refinementResponseSchema,
          abortSignal: AbortSignal.timeout(15_000),
          prompt: `You are configuring specialist AI engineering agents for the repository "${scan.repoName}".
Refine each agent's "rationale" (1 concise sentence referencing the exact detected libraries/tools) and "systemPrompt" (tailored to this repo's actual stack and conventions). Preserve the exact "slug" values provided.

RepoProfile:
${JSON.stringify(scan.profile, null, 2)}

Manifest Excerpt:
${manifestSnippet || '(no root manifest)'}

Base Agents:
${JSON.stringify(
  suggestedAgents.map((a) => ({ slug: a.slug, name: a.name, role: a.role, rationale: a.rationale })),
  null,
  2,
)}`,
        });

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
      } catch {
        // Gracefully fall back to deterministic suggestions if BYOK call fails
      }
    }
  }

  return {
    profile: scan.profile,
    suggestedAgents,
    scan: { ...scan, suggestedAgents },
  };
}
