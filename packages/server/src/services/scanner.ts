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

function walkShallow(rootPath: string, maxDepth = 3, maxFiles = 600): { files: string[]; topDirs: string[] } {
  const files: string[] = [];
  const topDirs: string[] = [];

  function visit(dir: string, depth: number) {
    if (files.length >= maxFiles || depth > maxDepth) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (files.length >= maxFiles) break;
      if (IGNORE_DIRS.has(entry.name)) continue;
      const full = path.join(dir, entry.name);
      const rel = path.relative(rootPath, full).replace(/\\/g, '/');
      if (entry.isDirectory()) {
        if (depth === 0) topDirs.push(entry.name);
        visit(full, depth + 1);
      } else {
        files.push(rel);
      }
    }
  }

  visit(rootPath, 0);
  return { files, topDirs };
}

export function scanRepository(rootPath: string): RepoScanResult {
  const resolved = path.resolve(rootPath);
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) {
    throw new Error(`Directory does not exist: ${resolved}`);
  }

  const stack = new Set<string>();
  const detectedFiles: string[] = [];
  const hasGit = fs.existsSync(path.join(resolved, '.git'));
  const { files, topDirs } = walkShallow(resolved);
  const fileSet = new Set(files);

  const checkFile = (rel: string, label?: string) => {
    if (fileSet.has(rel) || fs.existsSync(path.join(resolved, rel))) {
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
  const pkgFiles = files.filter((f) => path.basename(f) === 'package.json');
  let hasFrontend = false;
  let hasBackend = false;
  let hasTests = false;
  let hasInfra = false;

  for (const relPkg of pkgFiles) {
    detectedFiles.push(relPkg);
    const pkg = safeReadJson(path.join(resolved, relPkg));
    if (!pkg) continue;
    stack.add('Node.js');
    const deps = {
      ...(typeof pkg.dependencies === 'object' && pkg.dependencies ? (pkg.dependencies as Record<string, string>) : {}),
      ...(typeof pkg.devDependencies === 'object' && pkg.devDependencies ? (pkg.devDependencies as Record<string, string>) : {}),
    };

    if ('typescript' in deps) stack.add('TypeScript');
    if ('react' in deps) {
      stack.add('React');
      hasFrontend = true;
    }
    if ('next' in deps) {
      stack.add('Next.js');
      hasFrontend = true;
      hasBackend = true;
    }
    if ('vue' in deps || 'svelte' in deps) {
      stack.add('vue' in deps ? 'Vue' : 'Svelte');
      hasFrontend = true;
    }
    if ('vite' in deps) {
      stack.add('Vite');
      hasFrontend = true;
    }
    if ('tailwindcss' in deps || '@tailwindcss/vite' in deps) {
      stack.add('Tailwind CSS');
      hasFrontend = true;
    }
    if ('hono' in deps) {
      stack.add('Hono');
      hasBackend = true;
    }
    if ('express' in deps || 'fastify' in deps || '@nestjs/core' in deps) {
      stack.add('express' in deps ? 'Express' : 'fastify' in deps ? 'Fastify' : 'NestJS');
      hasBackend = true;
    }
    if ('drizzle-orm' in deps) {
      stack.add('Drizzle ORM');
      hasBackend = true;
    }
    if ('prisma' in deps || '@prisma/client' in deps) {
      stack.add('Prisma');
      hasBackend = true;
    }
    if ('better-sqlite3' in deps || 'sqlite3' in deps) {
      stack.add('SQLite');
      hasBackend = true;
    }
    if ('pg' in deps || 'postgres' in deps) {
      stack.add('PostgreSQL');
      hasBackend = true;
    }
    if ('vitest' in deps || 'jest' in deps || '@playwright/test' in deps) {
      stack.add('vitest' in deps ? 'Vitest' : 'jest' in deps ? 'Jest' : 'Playwright');
      hasTests = true;
    }
  }

  if (checkFile('tsconfig.json', 'TypeScript')) {
    // already added
  }

  // Python
  if (checkFile('pyproject.toml', 'Python') || checkFile('requirements.txt', 'Python')) {
    hasBackend = true;
    const pyText =
      safeReadText(path.join(resolved, 'pyproject.toml')) +
      '\n' +
      safeReadText(path.join(resolved, 'requirements.txt'));
    if (/fastapi/i.test(pyText)) stack.add('FastAPI');
    if (/django/i.test(pyText)) stack.add('Django');
    if (/flask/i.test(pyText)) stack.add('Flask');
    if (/pytest/i.test(pyText)) {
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

  const workflowFiles = files.filter((f) => f.startsWith('.github/workflows/') && (f.endsWith('.yml') || f.endsWith('.yaml')));
  if (workflowFiles.length > 0) {
    stack.add('GitHub Actions');
    detectedFiles.push(...workflowFiles.slice(0, 4));
    hasInfra = true;
  }

  if (files.some((f) => /\.(test|spec)\.[jt]sx?$/.test(f) || /_test\.py$|_test\.go$/.test(f))) {
    hasTests = true;
  }

  if (files.some((f) => /\.(tsx|jsx|css|scss|vue|svelte)$/.test(f))) {
    hasFrontend = true;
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
      fileCount: files.length,
      topDirs: topDirs.slice(0, 12),
      packageManager,
    },
  };
}
