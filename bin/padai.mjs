#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function printPadaiBanner(port = 4173) {
  const gold = '\x1b[38;5;214m';
  const white = '\x1b[1;37m';
  const dim = '\x1b[2m';
  const reset = '\x1b[0m';

  console.log(`
  ${gold}╭───╮${reset}   ${white}Pad${gold}AI${reset} ${dim}v1.0.0 — படை (Local-First Agent Squad)${reset}
  ${gold}│ ••│${reset}   ${dim}Workspace UI:${reset}  http://localhost:${port}
  ${gold}╰─•─╯${reset}   ${dim}Mode:${reset}          BYOK (Claude • Gemini • OpenAI • Ollama)
  `);
}

function parsePort(args) {
  const idx = args.findIndex((a) => a === '--port' || a === '-p');
  if (idx !== -1 && args[idx + 1]) {
    const parsed = Number(args[idx + 1]);
    if (Number.isInteger(parsed) && parsed > 0) return parsed;
  }
  return Number(process.env.PORT) || 4173;
}

async function main() {
  const args = process.argv.slice(2);
  const cmd = args[0] || 'start';

  if (cmd === '--help' || cmd === '-h') {
    console.log('Usage: padai <start|seed> [--port 4173]');
    process.exit(0);
  }

  if (cmd === 'seed') {
    const seedEntry = path.join(rootDir, 'packages', 'server', 'dist', 'db', 'seed.js');
    if (!fs.existsSync(seedEntry)) {
      console.error('PadAI server build not found. Run "pnpm build" first.');
      process.exit(1);
    }
    const { ensureSeedData } = await import(pathToFileURL(seedEntry).href);
    const { db, getDbPath, sqlite } = await import(
      pathToFileURL(path.join(rootDir, 'packages', 'server', 'dist', 'db', 'index.js')).href
    );
    const { skills, agents } = await import(
      pathToFileURL(path.join(rootDir, 'packages', 'server', 'dist', 'db', 'schema.js')).href
    );
    ensureSeedData();
    const loadedSkills = db.select().from(skills).all();
    const loadedAgents = db.select().from(agents).all();
    console.log(`SQLite DB: ${getDbPath()}`);
    console.log(`Loaded ${loadedSkills.length} skills & ${loadedAgents.length} agents.`);
    sqlite.close();
    process.exit(0);
  }

  if (cmd !== 'start') {
    console.error(`Unknown command: ${cmd}. Use "padai start" or "padai seed".`);
    process.exit(1);
  }

  const port = parsePort(args);
  const serverEntry = path.join(rootDir, 'packages', 'server', 'dist', 'index.js');
  const webDist = path.join(rootDir, 'packages', 'web', 'dist');

  if (!fs.existsSync(serverEntry)) {
    console.error('PadAI server build not found. Run "pnpm build" first.');
    process.exit(1);
  }

  process.env.PADAI_WEB_DIST = webDist;
  const mod = await import(pathToFileURL(serverEntry).href);
  await mod.startServer(port);
  printPadaiBanner(port);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
