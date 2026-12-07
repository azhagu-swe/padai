import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';

export const skills = sqliteTable('skills', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description').notNull(),
  triggerPatterns: text('trigger_patterns').notNull().default('[]'),
  allowedTools: text('allowed_tools').notNull().default('[]'),
  instructionsMd: text('instructions_md').notNull(),
  isBuiltin: integer('is_builtin').notNull().default(0),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
});

export const agents = sqliteTable('agents', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  roleTitle: text('role_title').notNull(),
  avatarColor: text('avatar_color').notNull().default('#F59E0B'),
  systemPrompt: text('system_prompt').notNull(),
  defaultProvider: text('default_provider').notNull().default('anthropic'),
  defaultModel: text('default_model').notNull().default('claude-sonnet-4-20250514'),
  skillIds: text('skill_ids').notNull().default('[]'),
  isBuiltin: integer('is_builtin').notNull().default(0),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
});

export const byokKeys = sqliteTable('byok_keys', {
  id: text('id').primaryKey(),
  provider: text('provider').notNull().unique(),
  encryptedSecret: text('encrypted_secret').notNull(),
  baseUrl: text('base_url'),
  defaultModel: text('default_model').notNull(),
  verified: integer('verified').notNull().default(0),
  updatedAt: integer('updated_at').notNull(),
});

export const workspaces = sqliteTable('workspaces', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  rootPath: text('root_path').notNull().unique(),
  gitRemote: text('git_remote'),
  techStack: text('tech_stack').notNull().default('[]'),
  squadAgentIds: text('squad_agent_ids').notNull().default('[]'),
  squadSkillIds: text('squad_skill_ids').notNull().default('[]'),
  agentModelOverrides: text('agent_model_overrides').notNull().default('{}'),
  safetyMode: text('safety_mode').notNull().default('ask'),
  stage: integer('stage').notNull().default(2),
  lastOpenedAt: integer('last_opened_at').notNull(),
  createdAt: integer('created_at').notNull(),
});

export const messages = sqliteTable('messages', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  channel: text('channel').notNull(),
  senderType: text('sender_type').notNull(),
  agentId: text('agent_id'),
  agentName: text('agent_name'),
  agentColor: text('agent_color'),
  content: text('content').notNull(),
  artifacts: text('artifacts').notNull().default('[]'),
  tokenUsage: text('token_usage'),
  createdAt: integer('created_at').notNull(),
});

export const prompts = sqliteTable('prompts', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  slug: text('slug').notNull().unique(),
  category: text('category').notNull().default('architecture'),
  description: text('description').notNull(),
  content: text('content').notNull(),
  tags: text('tags').notNull().default('[]'),
  isBuiltin: integer('is_builtin').notNull().default(0),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
});
