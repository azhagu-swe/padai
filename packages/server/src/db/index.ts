import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import * as schema from './schema.js';

export function getPadaiDir(): string {
  const dir = process.env.PADAI_HOME || path.join(os.homedir(), '.padai');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

export function getDbPath(): string {
  if (process.env.PADAI_DB_PATH) {
    const dir = path.dirname(process.env.PADAI_DB_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    return process.env.PADAI_DB_PATH;
  }
  return path.join(getPadaiDir(), 'padai.db');
}

const dbPath = getDbPath();
const sqlite = new Database(dbPath);
sqlite.pragma('journal_mode = WAL');
sqlite.pragma('synchronous = NORMAL');
sqlite.pragma('temp_store = MEMORY');
sqlite.pragma('cache_size = -16000');
sqlite.pragma('foreign_keys = ON');

// Ensure schema exists on first launch without manual migration steps
sqlite.exec(`
  CREATE TABLE IF NOT EXISTS skills (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL,
    trigger_patterns TEXT NOT NULL DEFAULT '[]',
    allowed_tools TEXT NOT NULL DEFAULT '[]',
    instructions_md TEXT NOT NULL,
    is_builtin INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS agents (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    role_title TEXT NOT NULL,
    avatar_color TEXT NOT NULL DEFAULT '#F59E0B',
    system_prompt TEXT NOT NULL,
    default_provider TEXT NOT NULL DEFAULT 'anthropic',
    default_model TEXT NOT NULL DEFAULT 'claude-sonnet-4-20250514',
    skill_ids TEXT NOT NULL DEFAULT '[]',
    is_builtin INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS byok_keys (
    id TEXT PRIMARY KEY,
    provider TEXT NOT NULL UNIQUE,
    encrypted_secret TEXT NOT NULL,
    base_url TEXT,
    default_model TEXT NOT NULL,
    verified INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS workspaces (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    root_path TEXT NOT NULL UNIQUE,
    git_remote TEXT,
    tech_stack TEXT NOT NULL DEFAULT '[]',
    squad_agent_ids TEXT NOT NULL DEFAULT '[]',
    squad_skill_ids TEXT NOT NULL DEFAULT '[]',
    agent_model_overrides TEXT NOT NULL DEFAULT '{}',
    safety_mode TEXT NOT NULL DEFAULT 'ask',
    stage INTEGER NOT NULL DEFAULT 2,
    last_opened_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL,
    channel TEXT NOT NULL,
    sender_type TEXT NOT NULL,
    agent_id TEXT,
    agent_name TEXT,
    agent_color TEXT,
    content TEXT NOT NULL,
    artifacts TEXT NOT NULL DEFAULT '[]',
    token_usage TEXT,
    created_at INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_messages_ws_channel ON messages(workspace_id, channel, created_at);

  CREATE TABLE IF NOT EXISTS prompts (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    category TEXT NOT NULL DEFAULT 'architecture',
    description TEXT NOT NULL,
    content TEXT NOT NULL,
    tags TEXT NOT NULL DEFAULT '[]',
    is_builtin INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
`);

export const db = drizzle(sqlite, { schema });
export { sqlite };
