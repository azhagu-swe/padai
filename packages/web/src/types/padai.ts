export type ProviderId = 'anthropic' | 'google' | 'openai' | 'ollama';

export interface Skill {
  id: string;
  name: string;
  slug: string;
  description: string;
  triggerPatterns: string[];
  allowedTools: string[];
  instructionsMd: string;
  isBuiltin: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface PromptTemplate {
  id: string;
  title: string;
  slug: string;
  category: string;
  description: string;
  content: string;
  tags: string[];
  isBuiltin: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface Agent {
  id: string;
  name: string;
  roleTitle: string;
  avatarColor: string;
  systemPrompt: string;
  defaultProvider: ProviderId;
  defaultModel: string;
  skillIds: string[];
  isBuiltin: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface ByokProviderInfo {
  provider: ProviderId;
  label: string;
  models: string[];
  defaultModel: string;
  baseUrl: string | null;
  verified: boolean;
  hasKey: boolean;
  maskedKey: string;
  source: 'vault' | 'env' | 'none';
  updatedAt: number | null;
}

export interface Workspace {
  id: string;
  name: string;
  rootPath: string;
  gitRemote: string | null;
  techStack: string[];
  squadAgentIds: string[];
  squadSkillIds: string[];
  agentModelOverrides: Record<string, { provider: string; model: string }>;
  safetyMode: 'ask' | 'auto';
  stage: number;
  lastOpenedAt: number;
  createdAt: number;
}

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

export interface FileTreeNode {
  name: string;
  path: string;
  type: 'file' | 'dir';
  gitStatus?: 'M' | 'A' | 'U' | 'D';
  children?: FileTreeNode[];
}

export interface DiffArtifact {
  kind: 'diff';
  id: string;
  filePath: string;
  summary: string;
  oldContent: string;
  newContent: string;
  status: 'pending' | 'accepted' | 'rejected';
}

export interface TerminalArtifact {
  kind: 'terminal';
  id: string;
  command: string;
  reason: string;
  status: 'pending' | 'ran' | 'skipped';
  output?: string;
  exitCode?: number;
}

export type MessageArtifact = DiffArtifact | TerminalArtifact;

export interface ChatMessage {
  id: string;
  workspaceId: string;
  channel: string;
  senderType: 'user' | 'agent' | 'system' | 'handoff';
  agentId?: string | null;
  agentName?: string | null;
  agentColor?: string | null;
  content: string;
  artifacts: MessageArtifact[];
  tokenUsage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    model: string;
    provider: string;
  } | null;
  createdAt: number;
}

export type DocLanguageId = 'en' | 'tanglish' | 'ta';

export type DocChapterSlug =
  | '01-USER-GUIDE'
  | '02-DEVELOPER-GUIDE'
  | '03-API-AND-DATA-REFERENCE'
  | '04-CONTRIBUTING-AND-TROUBLESHOOTING';

export interface DocLanguageInfo {
  id: DocLanguageId;
  label: string;
  nativeLabel: string;
}

export interface DocChapterMeta {
  slug: DocChapterSlug;
  number: string;
  title: string;
  description: string;
  available: boolean;
}

export interface DocHeading {
  level: 1 | 2 | 3;
  text: string;
  id: string;
}

export interface DocDocumentResponse {
  lang: DocLanguageId;
  slug: DocChapterSlug;
  title: string;
  content: string;
  headings: DocHeading[];
  readingTimeMin: number;
}
