import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import chokidar, { type FSWatcher } from 'chokidar';
import { simpleGit } from 'simple-git';
import { tServer, type ServerLocale } from '../i18n/index.js';

export interface FileTreeNode {
  name: string;
  path: string;
  type: 'file' | 'dir';
  gitStatus?: 'M' | 'A' | 'U' | 'D';
  children?: FileTreeNode[];
}

const IGNORED_NAMES = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  '.next',
  '.turbo',
  '.venv',
  'venv',
  '__pycache__',
  'target',
]);

export function resolveSafeWorkspacePath(
  rootPath: string,
  relativePath: string,
  locale: ServerLocale = 'en',
): string {
  const root = path.resolve(rootPath);
  const candidate = path.resolve(root, relativePath);
  const rel = path.relative(root, candidate);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error(tServer(locale, 'errors.pathEscapesRoot', { path: relativePath }));
  }
  return candidate;
}

export async function getGitStatusMap(rootPath: string): Promise<Map<string, 'M' | 'A' | 'U' | 'D'>> {
  const map = new Map<string, 'M' | 'A' | 'U' | 'D'>();
  try {
    const gitDir = path.join(rootPath, '.git');
    if (!fs.existsSync(gitDir)) return map;
    const git = simpleGit(rootPath);
    const status = await git.status();
    for (const f of status.modified) map.set(f.replace(/\\/g, '/'), 'M');
    for (const f of status.created) map.set(f.replace(/\\/g, '/'), 'A');
    for (const f of status.staged) if (!map.has(f.replace(/\\/g, '/'))) map.set(f.replace(/\\/g, '/'), 'A');
    for (const f of status.not_added) map.set(f.replace(/\\/g, '/'), 'U');
    for (const f of status.deleted) map.set(f.replace(/\\/g, '/'), 'D');
  } catch {
    // Non-git or unreadable git repo; return empty map gracefully
  }
  return map;
}

export async function getGitBranchName(rootPath: string): Promise<string | null> {
  try {
    const gitDir = path.join(rootPath, '.git');
    if (!fs.existsSync(gitDir)) return null;
    const branch = (await simpleGit(rootPath).revparse(['--abbrev-ref', 'HEAD'])).trim();
    return branch || null;
  } catch {
    return null;
  }
}

export function searchWorkspaceFiles(
  rootPath: string,
  query: string,
  maxMatches = 40,
): Array<{ file: string; line: number; text: string }> {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];
  const resolvedRoot = path.resolve(rootPath);
  const results: Array<{ file: string; line: number; text: string }> = [];

  function walk(dir: string, depth: number) {
    if (depth > 5 || results.length >= maxMatches) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (results.length >= maxMatches) return;
      if (IGNORED_NAMES.has(entry.name) || entry.name === 'pnpm-lock.yaml') continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath, depth + 1);
        continue;
      }
      try {
        const stat = fs.statSync(fullPath);
        if (stat.size > 250_000) continue;
        const text = fs.readFileSync(fullPath, 'utf8');
        if (text.includes('\u0000')) continue;
        const lines = text.split(/\r?\n/);
        const rel = path.relative(resolvedRoot, fullPath).replace(/\\/g, '/');
        for (let i = 0; i < lines.length; i++) {
          if (lines[i].toLowerCase().includes(needle)) {
            results.push({ file: rel, line: i + 1, text: lines[i].trim().slice(0, 180) });
            if (results.length >= maxMatches) return;
          }
        }
      } catch {
        // Skip unreadable files
      }
    }
  }

  walk(resolvedRoot, 0);
  return results;
}

export async function buildWorkspaceFileTree(rootPath: string, maxDepth = 4): Promise<FileTreeNode[]> {
  const gitMap = await getGitStatusMap(rootPath);
  const resolvedRoot = path.resolve(rootPath);

  function readDir(dir: string, depth: number): FileTreeNode[] {
    if (depth > maxDepth) return [];
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return [];
    }

    entries.sort((a, b) => {
      if (a.isDirectory() !== b.isDirectory()) return a.isDirectory() ? -1 : 1;
      return a.name.localeCompare(b.name);
    });

    const nodes: FileTreeNode[] = [];
    for (const entry of entries) {
      if (IGNORED_NAMES.has(entry.name)) continue;
      const fullPath = path.join(dir, entry.name);
      const relPath = path.relative(resolvedRoot, fullPath).replace(/\\/g, '/');

      if (entry.isDirectory()) {
        nodes.push({
          name: entry.name,
          path: relPath,
          type: 'dir',
          children: readDir(fullPath, depth + 1),
        });
      } else {
        nodes.push({
          name: entry.name,
          path: relPath,
          type: 'file',
          gitStatus: gitMap.get(relPath),
        });
      }
    }
    return nodes;
  }

  return readDir(resolvedRoot, 0);
}

export function readWorkspaceFile(
  rootPath: string,
  relativePath: string,
  locale: ServerLocale = 'en',
): string {
  const full = resolveSafeWorkspacePath(rootPath, relativePath, locale);
  if (!fs.existsSync(full) || fs.statSync(full).isDirectory()) {
    throw new Error(tServer(locale, 'errors.fileNotFound', { path: relativePath }));
  }
  const stat = fs.statSync(full);
  if (stat.size > 256 * 1024) {
    return fs.readFileSync(full, 'utf8').slice(0, 256 * 1024) + '\n\n/* ...truncated (>256KB) */';
  }
  return fs.readFileSync(full, 'utf8');
}

export function writeWorkspaceFile(rootPath: string, relativePath: string, content: string): void {
  const full = resolveSafeWorkspacePath(rootPath, relativePath);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, 'utf8');
}

function detectWindowsDrives(): string[] {
  if (process.platform !== 'win32') return [];
  const drives: string[] = [];
  for (let code = 65; code <= 90; code++) {
    const drive = `${String.fromCharCode(code)}:\\`;
    try {
      if (fs.existsSync(drive)) drives.push(drive);
    } catch {
      // ignore inaccessible drives
    }
  }
  return drives;
}

export function listLocalDirectories(dirPath?: string): {
  currentPath: string;
  parentPath: string | null;
  drives: string[];
  directories: Array<{ name: string; path: string }>;
} {
  let target = path.resolve(dirPath && dirPath.trim() ? dirPath.trim() : os.homedir());

  // Gracefully walk up to nearest existing directory, or fall back to homedir
  while (target && (!fs.existsSync(target) || !fs.statSync(target).isDirectory())) {
    const parent = path.dirname(target);
    if (parent === target) {
      target = os.homedir();
      break;
    }
    target = parent;
  }

  if (!fs.existsSync(target) || !fs.statSync(target).isDirectory()) {
    target = os.homedir();
  }

  const parent = path.dirname(target);
  const parentPath = parent !== target ? parent : null;
  let directories: Array<{ name: string; path: string }> = [];
  try {
    const entries = fs.readdirSync(target, { withFileTypes: true });
    directories = entries
      .filter((e) => e.isDirectory() && !e.name.startsWith('.'))
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(0, 120)
      .map((e) => ({
        name: e.name,
        path: path.join(target, e.name),
      }));
  } catch {
    directories = [];
  }

  return {
    currentPath: target,
    parentPath,
    drives: detectWindowsDrives(),
    directories,
  };
}

class WatcherManager {
  private watchers = new Map<string, FSWatcher>();

  ensureWatching(
    workspaceId: string,
    rootPath: string,
    onChange: (event: string, relPath: string) => void,
  ): void {
    if (this.watchers.has(workspaceId)) return;

    const watcher = chokidar.watch(rootPath, {
      ignored: /(^|[\\/])(\.git|node_modules|dist|build|\.next|\.venv|target)([\\/]|$)/,
      ignoreInitial: true,
      depth: 4,
    });

    const emit = (ev: string) => (filePath: string) => {
      const rel = path.relative(rootPath, filePath).replace(/\\/g, '/');
      onChange(ev, rel);
    };

    watcher.on('add', emit('add'));
    watcher.on('change', emit('change'));
    watcher.on('unlink', emit('unlink'));
    this.watchers.set(workspaceId, watcher);
  }

  closeAll(): void {
    for (const watcher of this.watchers.values()) {
      void watcher.close();
    }
    this.watchers.clear();
  }
}

export const workspaceWatchers = new WatcherManager();
