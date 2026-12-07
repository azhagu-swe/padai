#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function runCmd(cmd, args, cwd = rootDir) {
  const result = spawnSync(cmd, args, {
    cwd,
    encoding: 'utf8',
    shell: process.platform === 'win32',
  });
  return {
    status: result.status ?? 1,
    stdout: (result.stdout || '').trim(),
    stderr: (result.stderr || '').trim(),
  };
}

function hasTestFiles(dir) {
  if (!fs.existsSync(dir)) return false;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (hasTestFiles(full)) return true;
    } else if (/\.(test|spec)\.[cm]?[jt]sx?$/.test(entry.name)) {
      return true;
    }
  }
  return false;
}

function detectChangedFiles() {
  const changed = new Set();
  const statusRes = runCmd('git', ['status', '--porcelain']);
  if (statusRes.status === 0 && statusRes.stdout) {
    for (const line of statusRes.stdout.split(/\r?\n/)) {
      const file = line.slice(3).trim().replace(/^"|"$/g, '');
      if (file) changed.add(file.replace(/\\/g, '/'));
    }
  }
  const diffRes = runCmd('git', ['diff', '--name-only', 'HEAD']);
  if (diffRes.status === 0 && diffRes.stdout) {
    for (const file of diffRes.stdout.split(/\r?\n/)) {
      if (file.trim()) changed.add(file.trim().replace(/\\/g, '/'));
    }
  }
  return [...changed];
}

function resolveTargetWorkspaces(args) {
  if (args.includes('--all')) {
    return ['server', 'web'];
  }
  const explicit = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--pkg' && args[i + 1]) {
      explicit.push(args[i + 1].replace(/^@padai\//, ''));
      i++;
    }
  }
  if (explicit.length > 0) return [...new Set(explicit)];

  const changed = detectChangedFiles();
  if (changed.length === 0) return ['server', 'web'];

  const targets = new Set();
  for (const file of changed) {
    if (file === 'package.json' || file === 'tsconfig.base.json' || file === 'pnpm-workspace.yaml') {
      return ['server', 'web'];
    }
    if (file.startsWith('packages/server/')) targets.add('server');
    if (file.startsWith('packages/web/')) targets.add('web');
    if (file.startsWith('bin/')) targets.add('server');
  }
  return [...targets];
}

function verifyWorkspace(folder) {
  const pkgName = `@padai/${folder}`;
  const pkgDir = path.join(rootDir, 'packages', folder);
  if (!fs.existsSync(pkgDir)) {
    console.error(`[verify:agent] Unknown workspace: ${folder}`);
    return false;
  }

  const tc = runCmd('pnpm', ['--filter', pkgName, 'typecheck']);
  if (tc.status !== 0) {
    console.error(`[verify:agent] FAIL ${pkgName} (typecheck)\n${tc.stdout}\n${tc.stderr}`);
    return false;
  }

  let testSummary = '0 test files — skipped';
  if (hasTestFiles(path.join(pkgDir, 'src'))) {
    const tst = runCmd('pnpm', ['--filter', pkgName, 'test']);
    if (tst.status !== 0) {
      console.error(`[verify:agent] FAIL ${pkgName} (test)\n${tst.stdout}\n${tst.stderr}`);
      return false;
    }
    const match = tst.stdout.match(/Tests\s+\d+\s+passed[^\r\n]*/);
    testSummary = match ? match[0] : 'tests passed';
  }

  console.log(`[verify:agent] PASS ${pkgName} (typecheck ok; ${testSummary})`);
  return true;
}

function main() {
  const args = process.argv.slice(2);
  const boundary = runCmd('node', ['scripts/check-boundaries.mjs']);
  if (boundary.status !== 0) {
    console.error(boundary.stderr || boundary.stdout);
    process.exit(1);
  }
  console.log(boundary.stdout);

  const targets = resolveTargetWorkspaces(args);
  if (targets.length === 0) {
    console.log('[verify:agent] No workspace source files modified; only boundaries checked.');
    return;
  }

  for (const target of targets) {
    if (!verifyWorkspace(target)) {
      process.exit(1);
    }
  }
}

main();
