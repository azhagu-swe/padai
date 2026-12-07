import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { simpleGit } from 'simple-git';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const tempHome = fs.mkdtempSync(path.join(os.tmpdir(), 'padai-test-'));
process.env.PADAI_HOME = tempHome;
process.env.PADAI_DB_PATH = path.join(tempHome, 'test.db');

const { createApp } = await import('../app.js');
const { sqlite } = await import('../db/index.js');
const { encryptSecret, decryptSecret, maskSecret } = await import('../services/crypto.js');
const { scanRepository } = await import('../services/scanner.js');
const { workspaceWatchers } = await import('../services/workspace-fs.js');

describe('PadAI Server Production Integration Suite', () => {
  const app = createApp();
  let sampleRepoDir = '';
  let gitOriginDir = '';
  let cloneParentDir = '';

  beforeAll(async () => {
    sampleRepoDir = path.join(tempHome, 'sample-repo');
    fs.mkdirSync(sampleRepoDir, { recursive: true });
    fs.writeFileSync(
      path.join(sampleRepoDir, 'package.json'),
      JSON.stringify({
        name: 'demo-app',
        dependencies: { react: '^19.0.0', hono: '^4.0.0' },
        devDependencies: { typescript: '^5.8.0', vitest: '^3.0.0' },
      }),
    );
    fs.writeFileSync(path.join(sampleRepoDir, 'Dockerfile'), 'FROM node:22-alpine\n');

    // Create a local Git repo to test git clone offline
    gitOriginDir = path.join(tempHome, 'origin-repo');
    cloneParentDir = path.join(tempHome, 'clones');
    fs.mkdirSync(gitOriginDir, { recursive: true });
    fs.mkdirSync(cloneParentDir, { recursive: true });
    fs.writeFileSync(
      path.join(gitOriginDir, 'package.json'),
      JSON.stringify({ name: 'cloned-demo', dependencies: { react: '^19.0.0' } }),
    );
    const git = simpleGit(gitOriginDir);
    await git.init();
    await git.addConfig('user.name', 'PadAI Test');
    await git.addConfig('user.email', 'test@padai.local');
    await git.add('.');
    await git.commit('Initial commit');
  });

  afterAll(async () => {
    workspaceWatchers.closeAll();
    sqlite.close();
    fs.rmSync(tempHome, { recursive: true, force: true });
  });

  it('encrypts and decrypts BYOK secrets and supports BYOK vault CRUD', async () => {
    const raw = 'sk-ant-api03-supersecret123456';
    const enc = encryptSecret(raw);
    expect(enc).not.toContain(raw);
    expect(decryptSecret(enc)).toBe(raw);
    expect(maskSecret(raw)).toBe('sk-ant••••3456');

    const saveRes = await app.request('/api/byok/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: 'anthropic',
        apiKey: raw,
        defaultModel: 'claude-sonnet-4-20250514',
        skipRemoteCheck: true,
      }),
    });
    expect(saveRes.status).toBe(200);

    const listRes = await app.request('/api/byok');
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as {
      anyReady: boolean;
      providers: Array<{ provider: string; maskedKey: string }>;
    };
    expect(listJson.anyReady).toBe(true);
    expect(listJson.providers.find((p) => p.provider === 'anthropic')?.maskedKey).toBe(
      'sk-ant••••3456',
    );

    const delRes = await app.request('/api/byok/anthropic', { method: 'DELETE' });
    expect(delRes.status).toBe(200);
  });

  it('seeds 6 skills and supports full Skills CRUD', async () => {
    const skillsRes = await app.request('/api/skills');
    expect(skillsRes.status).toBe(200);
    const skillsJson = (await skillsRes.json()) as { skills: Array<{ name: string }> };
    expect(skillsJson.skills.length).toBe(6);

    const createRes = await app.request('/api/skills', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'GraphQL Schema Crafter',
        description: 'Builds typed GraphQL resolvers',
        triggerPatterns: ['*.graphql'],
        allowedTools: ['fs_read', 'fs_write'],
        instructionsMd: '# GraphQL\nFollow schema-first design.',
      }),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { skill: { id: string; name: string } };

    const updateRes = await app.request(`/api/skills/${created.skill.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ description: 'Updated GraphQL playbook' }),
    });
    expect(updateRes.status).toBe(200);

    const delRes = await app.request(`/api/skills/${created.skill.id}`, { method: 'DELETE' });
    expect(delRes.status).toBe(200);
  });

  it('seeds 4 agents and supports full Agents CRUD + duplicate', async () => {
    const agentsRes = await app.request('/api/agents');
    expect(agentsRes.status).toBe(200);
    const agentsJson = (await agentsRes.json()) as { agents: Array<{ name: string }> };
    expect(agentsJson.agents.map((a) => a.name)).toEqual(
      expect.arrayContaining(['Thalaivan', 'Kavi', 'Porul', 'Kaval']),
    );

    const createRes = await app.request('/api/agents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Vela',
        roleTitle: 'Database Specialist',
        avatarColor: '#A855F7',
        systemPrompt: 'Optimize SQLite indexes.',
        defaultProvider: 'openai',
        defaultModel: 'gpt-4o',
        skillIds: ['skill-codebase-architect'],
      }),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { agent: { id: string } };

    const dupRes = await app.request(`/api/agents/${created.agent.id}/duplicate`, {
      method: 'POST',
    });
    expect(dupRes.status).toBe(201);
    const dup = (await dupRes.json()) as { agent: { id: string; name: string } };
    expect(dup.agent.name).toBe('Vela Copy');

    const updRes = await app.request(`/api/agents/${created.agent.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roleTitle: 'Lead SQLite Architect' }),
    });
    expect(updRes.status).toBe(200);

    await app.request(`/api/agents/${created.agent.id}`, { method: 'DELETE' });
    await app.request(`/api/agents/${dup.agent.id}`, { method: 'DELETE' });
  });

  it('browses local directories gracefully even on partial non-existent paths', async () => {
    const res = await app.request(
      `/api/workspaces/browse-dirs?path=${encodeURIComponent(path.join(sampleRepoDir, 'does-not-exist'))}`,
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as { currentPath: string; drives: string[] };
    expect(fs.existsSync(json.currentPath)).toBe(true);
    expect(Array.isArray(json.drives)).toBe(true);
  });

  it('scans local workspace, reads files safely, and supports offline chat + diff/terminal artifacts', async () => {
    const scan = scanRepository(sampleRepoDir);
    expect(scan.techStack).toEqual(
      expect.arrayContaining(['Node.js', 'TypeScript', 'React', 'Hono', 'Vitest', 'Docker']),
    );

    const initRes = await app.request('/api/workspaces/init', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'local', localPath: sampleRepoDir }),
    });
    expect(initRes.status).toBe(200);
    const initJson = (await initRes.json()) as { workspace: { id: string; name: string } };

    // Read file & reject path traversal
    const fileRes = await app.request(
      `/api/workspaces/${initJson.workspace.id}/file?path=package.json`,
    );
    expect(fileRes.status).toBe(200);
    const badFileRes = await app.request(
      `/api/workspaces/${initJson.workspace.id}/file?path=../secret`,
    );
    expect(badFileRes.status).toBe(400);

    // Trigger offline orchestration without BYOK (generates DiffCard + TerminalCard)
    const chatRes = await app.request(`/api/workspaces/${initJson.workspace.id}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        channel: 'squad-group',
        prompt: 'Create a README doc note and run status check',
      }),
    });
    expect(chatRes.status).toBe(202);

    // Wait briefly for async offline turn persistence
    await new Promise((r) => setTimeout(r, 200));

    const msgsRes = await app.request(
      `/api/workspaces/${initJson.workspace.id}/messages?channel=squad-group`,
    );
    expect(msgsRes.status).toBe(200);
    const msgsJson = (await msgsRes.json()) as {
      messages: Array<{
        id: string;
        senderType: string;
        artifacts: Array<{ id: string; kind: string; status: string }>;
      }>;
    };
    const agentMsg = msgsJson.messages.find((m) => m.senderType === 'agent' && m.artifacts.length > 0);
    expect(agentMsg).toBeDefined();

    const diffArt = agentMsg!.artifacts.find((a) => a.kind === 'diff');
    const termArt = agentMsg!.artifacts.find((a) => a.kind === 'terminal');
    expect(diffArt).toBeDefined();
    expect(termArt).toBeDefined();

    // Accept diff -> writes PADAI_NOTES.md to disk
    const diffRes = await app.request(
      `/api/workspaces/${initJson.workspace.id}/artifacts/diff`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messageId: agentMsg!.id,
          artifactId: diffArt!.id,
          action: 'accept',
        }),
      },
    );
    expect(diffRes.status).toBe(200);
    expect(fs.existsSync(path.join(sampleRepoDir, 'PADAI_NOTES.md'))).toBe(true);

    // Skip terminal artifact
    const termRes = await app.request(
      `/api/workspaces/${initJson.workspace.id}/artifacts/terminal`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messageId: agentMsg!.id,
          artifactId: termArt!.id,
          action: 'skip',
        }),
      },
    );
    expect(termRes.status).toBe(200);

    // Rescan workspace & list files with optional branch metadata
    const rescanRes = await app.request(`/api/workspaces/${initJson.workspace.id}/rescan`, {
      method: 'POST',
    });
    expect(rescanRes.status).toBe(200);

    const filesRes = await app.request(`/api/workspaces/${initJson.workspace.id}/files`);
    expect(filesRes.status).toBe(200);
    const filesJson = (await filesRes.json()) as { tree: unknown[]; branch: string | null };
    expect(Array.isArray(filesJson.tree)).toBe(true);
    expect('branch' in filesJson).toBe(true);

    // Clear channel messages
    const clearRes = await app.request(
      `/api/workspaces/${initJson.workspace.id}/messages?channel=squad-group`,
      { method: 'DELETE' },
    );
    expect(clearRes.status).toBe(200);
    const afterClearRes = await app.request(
      `/api/workspaces/${initJson.workspace.id}/messages?channel=squad-group`,
    );
    const afterClearJson = (await afterClearRes.json()) as { messages: unknown[] };
    expect(afterClearJson.messages.length).toBe(0);
  });

  it('clones a git repository via POST /api/workspaces/init mode=clone', async () => {
    const cloneRes = await app.request('/api/workspaces/init', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'clone',
        gitUrl: gitOriginDir,
        parentDir: cloneParentDir,
        folderName: 'cloned-output',
      }),
    });
    expect(cloneRes.status).toBe(200);
    const cloneJson = (await cloneRes.json()) as {
      workspace: { id: string; rootPath: string; techStack: string[] };
    };
    expect(fs.existsSync(path.join(cloneJson.workspace.rootPath, 'package.json'))).toBe(true);
    expect(cloneJson.workspace.techStack).toEqual(expect.arrayContaining(['Node.js', 'React']));
  });

  it('seeds 9 prompts and supports full Prompts CRUD + duplicate', async () => {
    const listRes = await app.request('/api/prompts');
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as { prompts: Array<{ title: string }> };
    expect(listJson.prompts.length).toBe(9);

    const createRes = await app.request('/api/prompts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Database Index Audit',
        category: 'backend',
        description: 'Check slow SQLite queries and add missing indexes',
        content: '@Porul Inspect queries in {{file}} and suggest indexes.',
        tags: ['sqlite', 'perf'],
      }),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { prompt: { id: string } };

    const dupRes = await app.request(`/api/prompts/${created.prompt.id}/duplicate`, {
      method: 'POST',
    });
    expect(dupRes.status).toBe(201);
    const dup = (await dupRes.json()) as { prompt: { id: string; title: string } };
    expect(dup.prompt.title).toBe('Database Index Audit Copy');

    const updRes = await app.request(`/api/prompts/${created.prompt.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ category: 'security' }),
    });
    expect(updRes.status).toBe(200);

    await app.request(`/api/prompts/${created.prompt.id}`, { method: 'DELETE' });
    await app.request(`/api/prompts/${dup.prompt.id}`, { method: 'DELETE' });
  });

  it('lists docs languages and chapters and rejects invalid lang/slug with 400', async () => {
    const indexRes = await app.request('/api/docs');
    expect(indexRes.status).toBe(200);
    const indexJson = (await indexRes.json()) as {
      languages: Array<{ id: string; label: string; nativeLabel: string }>;
      chapters: Array<{
        slug: string;
        number: string;
        title: string;
        description: string;
        available: boolean;
      }>;
    };
    expect(indexJson.languages).toHaveLength(3);
    expect(indexJson.languages.map((l) => l.id)).toEqual(['en', 'tanglish', 'ta']);
    expect(indexJson.chapters).toHaveLength(4);
    expect(indexJson.chapters.map((c) => c.slug)).toEqual([
      '01-USER-GUIDE',
      '02-DEVELOPER-GUIDE',
      '03-API-AND-DATA-REFERENCE',
      '04-CONTRIBUTING-AND-TROUBLESHOOTING',
    ]);

    const badLangRes = await app.request('/api/docs/fr/01-USER-GUIDE');
    expect(badLangRes.status).toBe(400);

    const badSlugRes = await app.request('/api/docs/en/unknown-chapter');
    expect(badSlugRes.status).toBe(400);

    const traversalRes = await app.request('/api/docs/en/..%2F..%2Fpackage.json');
    expect(traversalRes.status).toBe(400);
  });
});
