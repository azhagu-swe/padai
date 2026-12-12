import fs from 'node:fs';
import path from 'node:path';

export interface RepoScanResult {
  rootPath: string;
  repoName: string;
  techStack: string[];
  recommendedAgentIds: string[];
  recommendedSkillIds: string[];
  detectedFiles: string[];
  summary: {
    hasGit: boolean;
    fileCount: number;
    topDirs: string[];
    packageManager: string | null;
  };
}

const IGNORE_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  '.next',
  '.venv',
  'venv',
  '__pycache__',
  'target',
  '.turbo',
]);

const TEST_FILE_RE = /\.(test|spec)\.[jt]sx?$|_test\.py$|_test\.go$/;
const FRONTEND_FILE_RE = /\.(tsx|jsx|css|scss|vue|svelte)$/;
const FASTAPI_RE = /fastapi/i;
const DJANGO_RE = /django/i;
const FLASK_RE = /flask/i;
const PYTEST_RE = /pytest/i;

function safeReadJson(filePath: string): Record<string, unknown> | null {
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw) as Record<string, unknown>;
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

interface WalkSummary {
  fileCount: number;
  truncated: boolean;
  fileSet: Set<string>;
  topDirs: string[];
  pkgFiles: string[];
  workflowFiles: string[];
  hasTests: boolean;
  hasFrontend: boolean;
}

function walkShallow(rootPath: string, maxDepth = 3, maxFiles = 600): WalkSummary {
  let fileCount = 0;
  const fileSet = new Set<string>();
  const topDirs: string[] = [];
  const pkgFiles: string[] = [];
  const workflowFiles: string[] = [];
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
      if (IGNORE_DIRS.has(entry.name)) continue;
      const full = path.join(dir, entry.name);
      const rel = path.relative(rootPath, full).replace(/\\/g, '/');
      if (entry.isDirectory()) {
        if (depth === 0) topDirs.push(entry.name);
        visit(full, depth + 1);
      } else {
        fileCount++;
        fileSet.add(rel);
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
  return { fileCount, truncated, fileSet, topDirs, pkgFiles, workflowFiles, hasTests, hasFrontend };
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

  const stack = new Set<string>();
  const detectedFiles: string[] = [];
  const hasGit = fs.existsSync(path.join(resolved, '.git'));
  const walk = walkShallow(resolved);
  const { fileSet, topDirs, pkgFiles, workflowFiles } = walk;

  const checkFile = (rel: string, label?: string) => {
    if (fileSet.has(rel) || (walk.truncated && fs.existsSync(path.join(resolved, rel)))) {
      detectedFiles.push(rel);
      if (label) stack.add(label);
      return true;
    }
    return false;
  };

  let packageManager: string | null = null;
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

  // Inspect package.json (root and workspaces)
  let hasFrontend = walk.hasFrontend;
  let hasBackend = false;
  let hasTests = walk.hasTests;
  let hasInfra = false;

  for (const relPkg of pkgFiles) {
    detectedFiles.push(relPkg);
    const pkg = safeReadJson(path.join(resolved, relPkg));
    if (!pkg) continue;
    stack.add('Node.js');
    const deps =
      typeof pkg.dependencies === 'object' && pkg.dependencies
        ? (pkg.dependencies as Record<string, unknown>)
        : null;
    const devDeps =
      typeof pkg.devDependencies === 'object' && pkg.devDependencies
        ? (pkg.devDependencies as Record<string, unknown>)
        : null;

    if (hasDep(deps, devDeps, 'typescript')) stack.add('TypeScript');
    if (hasDep(deps, devDeps, 'react')) {
      stack.add('React');
      hasFrontend = true;
    }
    if (hasDep(deps, devDeps, 'next')) {
      stack.add('Next.js');
      hasFrontend = true;
      hasBackend = true;
    }
    const hasVue = hasDep(deps, devDeps, 'vue');
    if (hasVue || hasDep(deps, devDeps, 'svelte')) {
      stack.add(hasVue ? 'Vue' : 'Svelte');
      hasFrontend = true;
    }
    if (hasDep(deps, devDeps, 'vite')) {
      stack.add('Vite');
      hasFrontend = true;
    }
    if (hasDep(deps, devDeps, 'tailwindcss') || hasDep(deps, devDeps, '@tailwindcss/vite')) {
      stack.add('Tailwind CSS');
      hasFrontend = true;
    }
    if (hasDep(deps, devDeps, 'hono')) {
      stack.add('Hono');
      hasBackend = true;
    }
    const hasExpress = hasDep(deps, devDeps, 'express');
    const hasFastify = hasDep(deps, devDeps, 'fastify');
    if (hasExpress || hasFastify || hasDep(deps, devDeps, '@nestjs/core')) {
      stack.add(hasExpress ? 'Express' : hasFastify ? 'Fastify' : 'NestJS');
      hasBackend = true;
    }
    if (hasDep(deps, devDeps, 'drizzle-orm')) {
      stack.add('Drizzle ORM');
      hasBackend = true;
    }
    if (hasDep(deps, devDeps, 'prisma') || hasDep(deps, devDeps, '@prisma/client')) {
      stack.add('Prisma');
      hasBackend = true;
    }
    if (hasDep(deps, devDeps, 'better-sqlite3') || hasDep(deps, devDeps, 'sqlite3')) {
      stack.add('SQLite');
      hasBackend = true;
    }
    if (hasDep(deps, devDeps, 'pg') || hasDep(deps, devDeps, 'postgres')) {
      stack.add('PostgreSQL');
      hasBackend = true;
    }
    const hasVitest = hasDep(deps, devDeps, 'vitest');
    const hasJest = hasDep(deps, devDeps, 'jest');
    if (hasVitest || hasJest || hasDep(deps, devDeps, '@playwright/test')) {
      stack.add(hasVitest ? 'Vitest' : hasJest ? 'Jest' : 'Playwright');
      hasTests = true;
    }
  }

  checkFile('tsconfig.json', 'TypeScript');

  // Python
  if (checkFile('pyproject.toml', 'Python') || checkFile('requirements.txt', 'Python')) {
    hasBackend = true;
    const pyText =
      safeReadText(path.join(resolved, 'pyproject.toml')) +
      '\n' +
      safeReadText(path.join(resolved, 'requirements.txt'));
    if (FASTAPI_RE.test(pyText)) stack.add('FastAPI');
    if (DJANGO_RE.test(pyText)) stack.add('Django');
    if (FLASK_RE.test(pyText)) stack.add('Flask');
    if (PYTEST_RE.test(pyText)) {
      stack.add('Pytest');
      hasTests = true;
    }
  }

  if (checkFile('go.mod', 'Go')) hasBackend = true;
  if (checkFile('Cargo.toml', 'Rust')) hasBackend = true;

  if (checkFile('prisma/schema.prisma', 'Prisma')) hasBackend = true;
  if (checkFile('Dockerfile', 'Docker') || checkFile('docker-compose.yml', 'Docker') || checkFile('docker-compose.yaml', 'Docker')) {
    hasInfra = true;
  }

  if (workflowFiles.length > 0) {
    stack.add('GitHub Actions');
    detectedFiles.push(...workflowFiles);
    hasInfra = true;
  }

  // Recommend agents
  const recommendedAgentIds = new Set<string>(['agent-thalaivan', 'agent-kaval']);
  if (hasFrontend) recommendedAgentIds.add('agent-kavi');
  if (hasBackend || hasInfra) recommendedAgentIds.add('agent-porul');
  if (!hasFrontend && !hasBackend) {
    recommendedAgentIds.add('agent-kavi');
    recommendedAgentIds.add('agent-porul');
  }

  // Recommend skills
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
    repoName: path.basename(resolved),
    techStack: Array.from(stack),
    recommendedAgentIds: Array.from(recommendedAgentIds),
    recommendedSkillIds: Array.from(recommendedSkillIds),
    detectedFiles: Array.from(new Set(detectedFiles)).slice(0, 20),
    summary: {
      hasGit,
      fileCount: walk.fileCount,
      topDirs: topDirs.slice(0, 12),
      packageManager,
    },
  };
}
