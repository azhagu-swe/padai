#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const packagesDir = path.join(rootDir, 'packages');

const CODE_EXTS = new Set(['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs']);
const IGNORE_DIRS = new Set(['node_modules', 'dist', 'build', '.git', '.turbo', '.nx', 'coverage']);

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function collectFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectFiles(full, out);
    } else if (CODE_EXTS.has(path.extname(entry.name))) {
      out.push(full);
    }
  }
  return out;
}

function extractSpecifiers(sourceText) {
  const specs = [];
  const patterns = [
    /(?:import|export)\s+(?:type\s+)?[\s\S]*?\s+from\s+['"]([^'"]+)['"]/g,
    /(?:^|\n)\s*import\s+['"]([^'"]+)['"]/g,
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  ];
  for (const re of patterns) {
    let match;
    while ((match = re.exec(sourceText)) !== null) {
      specs.push(match[1]);
    }
  }
  return specs;
}

function main() {
  const errors = [];
  const rootPkg = readJson(path.join(rootDir, 'package.json'));

  const pkgDirs = fs.existsSync(packagesDir)
    ? fs
        .readdirSync(packagesDir, { withFileTypes: true })
        .filter((d) => d.isDirectory() && fs.existsSync(path.join(packagesDir, d.name, 'package.json')))
        .map((d) => ({
          folder: d.name,
          dir: path.join(packagesDir, d.name),
          manifest: readJson(path.join(packagesDir, d.name, 'package.json')),
        }))
    : [];

  // 1. Check cross-workspace relative imports and undeclared @padai/* imports
  for (const pkg of pkgDirs) {
    const srcFiles = collectFiles(path.join(pkg.dir, 'src'));
    const declaredDeps = new Set([
      ...Object.keys(pkg.manifest.dependencies || {}),
      ...Object.keys(pkg.manifest.devDependencies || {}),
      ...Object.keys(pkg.manifest.peerDependencies || {}),
    ]);

    for (const file of srcFiles) {
      const relFile = path.relative(rootDir, file).replace(/\\/g, '/');
      const content = fs.readFileSync(file, 'utf8');
      for (const spec of extractSpecifiers(content)) {
        if (spec.startsWith('.')) {
          const resolved = path.resolve(path.dirname(file), spec);
          const relFromPkg = path.relative(pkg.dir, resolved);
          if (relFromPkg.startsWith('..') || path.isAbsolute(relFromPkg)) {
            errors.push(
              `[BOUNDARY] ${relFile} imports outside "${pkg.manifest.name}" via "${spec}".\n` +
                `  Fix: Keep packages isolated. Extract shared code to a workspace package or mirror DTO contracts in docs/ai/api-and-schemas.md.`,
            );
          }
        } else if (spec.startsWith('@padai/') && spec !== pkg.manifest.name && !declaredDeps.has(spec)) {
          errors.push(
            `[BOUNDARY] ${relFile} imports "${spec}" without declaring it in ${pkg.folder}/package.json.\n` +
              `  Fix: Add "${spec}": "workspace:*" to packages/${pkg.folder}/package.json dependencies or remove the coupling.`,
          );
        }
      }
    }
  }

  // 2. Check CLI bin/ files never import raw packages/*/src/ directly
  for (const binFile of collectFiles(path.join(rootDir, 'bin'))) {
    const relFile = path.relative(rootDir, binFile).replace(/\\/g, '/');
    const content = fs.readFileSync(binFile, 'utf8');
    if (/packages\/[^/]+\/src|['"]\.\.\/packages\/[^'"]*\/src/.test(content)) {
      errors.push(
        `[BOUNDARY] ${relFile} references raw packages/*/src/ directly.\n` +
          `  Fix: CLI entrypoints in bin/ must only load compiled packages/*/dist/ outputs.`,
      );
    }
  }

  // 3. Check shared dependency version drift across root + workspaces
  const depVersions = new Map();
  const manifests = [{ name: rootPkg.name, data: rootPkg }, ...pkgDirs.map((p) => ({ name: p.manifest.name, data: p.manifest }))];
  for (const m of manifests) {
    const combined = { ...(m.data.dependencies || {}), ...(m.data.devDependencies || {}) };
    for (const [dep, ver] of Object.entries(combined)) {
      if (!depVersions.has(dep)) depVersions.set(dep, []);
      depVersions.get(dep).push({ pkg: m.name, ver });
    }
  }

  for (const [dep, usages] of depVersions.entries()) {
    const unique = new Set(usages.map((u) => u.ver));
    if (unique.size > 1) {
      const detail = usages.map((u) => `${u.pkg}=${u.ver}`).join(', ');
      errors.push(
        `[VERSION DRIFT] "${dep}" differs across workspaces (${detail}).\n` +
          `  Fix: Align "${dep}" to a single version range in each package.json and run pnpm install.`,
      );
    }
  }

  if (errors.length > 0) {
    console.error(errors.join('\n\n'));
    process.exit(1);
  }

  console.log(
    `[check:boundaries] OK — ${pkgDirs.length} workspaces checked, 0 boundary violations, 0 version drift.`,
  );
}

main();
