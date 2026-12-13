import { translate } from '@/i18n/core';
import { useAppStore } from '@/store/useAppStore';
import type {
  Agent,
  ByokProviderInfo,
  ChatMessage,
  DocChapterMeta,
  DocDocumentResponse,
  DocLanguageInfo,
  FileTreeNode,
  GreenfieldBootstrapInput,
  GreenfieldDocBundle,
  PromptTemplate,
  ProviderId,
  RepoProfile,
  RepoScanResult,
  Skill,
  SuggestedAgent,
  Workspace,
} from '@/types/padai';

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const lang = useAppStore.getState().language;
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      'X-Padai-Lang': lang,
      ...(init?.headers || {}),
    },
    ...init,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      typeof data?.error === 'string'
        ? data.error
        : data?.error?.formErrors?.[0] || translate(lang, 'errors.httpError', { status: res.status });
    throw new Error(msg);
  }
  return data as T;
}

export const api = {
  // Skills
  listSkills: (q = '') =>
    request<{ skills: Skill[] }>(`/api/skills${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  createSkill: (payload: Partial<Skill>) =>
    request<{ skill: Skill }>('/api/skills', { method: 'POST', body: JSON.stringify(payload) }),
  updateSkill: (id: string, payload: Partial<Skill>) =>
    request<{ skill: Skill }>(`/api/skills/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteSkill: (id: string) =>
    request<{ ok: boolean }>(`/api/skills/${id}`, { method: 'DELETE' }),

  // Prompts
  listPrompts: (q = '', category = '') => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (category && category !== 'all') params.set('category', category);
    const qs = params.toString();
    return request<{ prompts: PromptTemplate[] }>(`/api/prompts${qs ? `?${qs}` : ''}`);
  },
  createPrompt: (payload: Partial<PromptTemplate>) =>
    request<{ prompt: PromptTemplate }>('/api/prompts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  duplicatePrompt: (id: string) =>
    request<{ prompt: PromptTemplate }>(`/api/prompts/${id}/duplicate`, { method: 'POST' }),
  updatePrompt: (id: string, payload: Partial<PromptTemplate>) =>
    request<{ prompt: PromptTemplate }>(`/api/prompts/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deletePrompt: (id: string) =>
    request<{ ok: boolean }>(`/api/prompts/${id}`, { method: 'DELETE' }),

  // Agents
  listAgents: (q = '', workspaceId?: string) => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (workspaceId) params.set('workspaceId', workspaceId);
    const qs = params.toString();
    return request<{ agents: Agent[] }>(`/api/agents${qs ? `?${qs}` : ''}`);
  },
  createAgent: (payload: Partial<Agent>) =>
    request<{ agent: Agent }>('/api/agents', { method: 'POST', body: JSON.stringify(payload) }),
  duplicateAgent: (id: string) =>
    request<{ agent: Agent }>(`/api/agents/${id}/duplicate`, { method: 'POST' }),
  updateAgent: (id: string, payload: Partial<Agent>) =>
    request<{ agent: Agent }>(`/api/agents/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteAgent: (id: string) =>
    request<{ ok: boolean }>(`/api/agents/${id}`, { method: 'DELETE' }),

  // BYOK
  listByok: () => request<{ providers: ByokProviderInfo[]; anyReady: boolean }>('/api/byok'),
  verifyByok: (payload: {
    provider: ProviderId;
    apiKey?: string;
    baseUrl?: string | null;
    defaultModel: string;
    skipRemoteCheck?: boolean;
  }) => request<{ ok: boolean; models?: string[]; error?: string }>('/api/byok/verify', {
    method: 'POST',
    body: JSON.stringify(payload),
  }),
  fetchOllamaModels: (baseUrl: string) =>
    request<{ ok: boolean; models: string[]; error?: string }>(
      `/api/byok/ollama/models?baseUrl=${encodeURIComponent(baseUrl)}`,
    ),
  deleteByok: (provider: ProviderId) =>
    request<{ ok: boolean }>(`/api/byok/${provider}`, { method: 'DELETE' }),

  // Workspaces
  listWorkspaces: () => request<{ workspaces: Workspace[] }>('/api/workspaces'),
  browseDirs: (dirPath?: string) =>
    request<{
      currentPath: string;
      parentPath: string | null;
      drives?: string[];
      directories: Array<{ name: string; path: string }>;
    }>(
      `/api/workspaces/browse-dirs${dirPath ? `?path=${encodeURIComponent(dirPath)}` : ''}`,
    ),
  initWorkspace: (
    payload:
      | { mode: 'local'; localPath: string }
      | { mode: 'clone'; gitUrl: string; parentDir: string; folderName?: string; cloneId?: string },
  ) =>
    request<{ workspace: Workspace; scan: RepoScanResult }>('/api/workspaces/init', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getWorkspace: (id: string) =>
    request<{ workspace: Workspace; scan: RepoScanResult | null }>(`/api/workspaces/${id}`),
  rescanWorkspace: (id: string) =>
    request<{ workspace: Workspace; scan: RepoScanResult }>(`/api/workspaces/${id}/rescan`, {
      method: 'POST',
    }),
  scanWorkspace: (id: string) =>
    request<{ profile: RepoProfile; suggestedAgents: SuggestedAgent[]; workspace: Workspace }>(
      `/api/workspaces/${id}/scan`,
      { method: 'POST' },
    ),
  bootstrapAgents: (id: string, agents: SuggestedAgent[]) =>
    request<{ agents: Agent[]; workspace: Workspace }>(`/api/workspaces/${id}/bootstrap/agents`, {
      method: 'POST',
      body: JSON.stringify({ agents }),
    }),
  bootstrapGreenfield: (id: string, payload: GreenfieldBootstrapInput) =>
    request<GreenfieldDocBundle>(`/api/workspaces/${id}/bootstrap/greenfield`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  applyWorkspaceFiles: (id: string, files: Array<{ path: string; content: string }>) =>
    request<{ ok: boolean; writtenPaths: string[] }>(`/api/workspaces/${id}/files/apply`, {
      method: 'POST',
      body: JSON.stringify({ files }),
    }),
  updateSquad: (
    id: string,
    payload: {
      squadAgentIds?: string[];
      squadSkillIds?: string[];
      agentModelOverrides?: Record<string, { provider: string; model: string }>;
      safetyMode?: 'ask' | 'auto';
      stage?: number;
    },
  ) =>
    request<{ workspace: Workspace }>(`/api/workspaces/${id}/squad`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  getFiles: (id: string) =>
    request<{ tree: FileTreeNode[]; branch?: string | null }>(`/api/workspaces/${id}/files`),
  readFile: (id: string, filePath: string) =>
    request<{ path: string; content: string }>(
      `/api/workspaces/${id}/file?path=${encodeURIComponent(filePath)}`,
    ),
  getMessages: (id: string, channel?: string) =>
    request<{ messages: ChatMessage[] }>(
      `/api/workspaces/${id}/messages${channel ? `?channel=${encodeURIComponent(channel)}` : ''}`,
    ),
  clearMessages: (id: string, channel?: string) =>
    request<{ ok: boolean; deleted: number }>(
      `/api/workspaces/${id}/messages${channel ? `?channel=${encodeURIComponent(channel)}` : ''}`,
      { method: 'DELETE' },
    ),
  sendChat: (id: string, channel: string, prompt: string) =>
    request<{ ok: boolean; accepted: boolean }>(`/api/workspaces/${id}/chat`, {
      method: 'POST',
      body: JSON.stringify({ channel, prompt }),
    }),
  actOnDiff: (id: string, messageId: string, artifactId: string, action: 'accept' | 'reject') =>
    request<{ ok: boolean }>(`/api/workspaces/${id}/artifacts/diff`, {
      method: 'POST',
      body: JSON.stringify({ messageId, artifactId, action }),
    }),
  actOnTerminal: (id: string, messageId: string, artifactId: string, action: 'run' | 'skip') =>
    request<{ ok: boolean }>(`/api/workspaces/${id}/artifacts/terminal`, {
      method: 'POST',
      body: JSON.stringify({ messageId, artifactId, action }),
    }),
  deleteWorkspace: (id: string) =>
    request<{ ok: boolean }>(`/api/workspaces/${id}`, { method: 'DELETE' }),

  // Docs
  listDocs: (lang?: string) =>
    request<{ languages: DocLanguageInfo[]; chapters: DocChapterMeta[] }>(
      `/api/docs${lang ? `?lang=${encodeURIComponent(lang)}` : ''}`,
    ),
  getDoc: (lang: string, slug: string) =>
    request<DocDocumentResponse>(
      `/api/docs/${encodeURIComponent(lang)}/${encodeURIComponent(slug)}`,
    ),
};
