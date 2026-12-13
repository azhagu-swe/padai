import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeftRight,
  ArrowUp,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  Download,
  GitBranch,
  Menu,
  MessageSquareText,
  RefreshCw,
  Settings,
  Shield,
  Sparkles,
  Terminal as TerminalIcon,
  Trash2,
  Zap,
} from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { DiffCard } from '@/components/DiffCard';
import { TerminalCard } from '@/components/TerminalCard';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Modal } from '@/components/ui/Modal';
import { QueryErrorState } from '@/components/ui/QueryStates';
import { useToast } from '@/components/ui/Toast';
import { InspectorPanel } from '@/components/workspace/InspectorPanel';
import { WorkspaceSidebarPane } from '@/components/workspace/WorkspaceSidebarPane';
import { useTranslation } from '@/i18n/useTranslation';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import type { Agent, ChatMessage, DiffArtifact, PromptTemplate } from '@/types/padai';

function formatTimeUtc(ts: number): string {
  return new Date(ts).toISOString().slice(11, 16) + ' UTC';
}

interface ChatMessageRowProps {
  msg: ChatMessage;
  highlighted: boolean;
  onRegisterRef: (id: string, el: HTMLDivElement | null) => void;
  onAcceptAllPending: (messageId: string, pending: DiffArtifact[]) => Promise<void>;
  onDiffAction: (messageId: string, artifactId: string, action: 'accept' | 'reject') => Promise<void>;
  onTerminalAction: (messageId: string, artifactId: string, action: 'run' | 'skip') => Promise<void>;
}

const ChatMessageRow: React.FC<ChatMessageRowProps> = React.memo(({
  msg,
  highlighted,
  onRegisterRef,
  onAcceptAllPending,
  onDiffAction,
  onTerminalAction,
}) => {
  const { t } = useTranslation();

  const artifactSummary = useMemo(() => {
    let diffCount = 0;
    let termCount = 0;
    const pendingDiffs: DiffArtifact[] = [];
    for (const a of msg.artifacts) {
      if (a.kind === 'diff') {
        diffCount++;
        if (a.status === 'pending') pendingDiffs.push(a);
      } else {
        termCount++;
      }
    }
    return { diffCount, termCount, pendingDiffs };
  }, [msg.artifacts]);

  const handleDiffAction = useCallback(
    (artifactId: string, action: 'accept' | 'reject') =>
      onDiffAction(msg.id, artifactId, action),
    [msg.id, onDiffAction],
  );

  const handleTerminalAction = useCallback(
    (artifactId: string, action: 'run' | 'skip') =>
      onTerminalAction(msg.id, artifactId, action),
    [msg.id, onTerminalAction],
  );

  if (msg.senderType === 'handoff') {
    return (
      <div className="flex items-center gap-3 py-1">
        <div className="h-px flex-1 bg-border-hairline" />
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border-hairline bg-bg-surface px-3 py-1 font-mono text-[11px] text-gold">
          <ArrowLeftRight className="h-3 w-3" />
          <span>{msg.content}</span>
        </span>
        <div className="h-px flex-1 bg-border-hairline" />
      </div>
    );
  }

  if (msg.senderType === 'user') {
    return (
      <div className="flex items-start justify-end gap-3">
        <div className="flex max-w-2xl flex-col gap-1 rounded-lg border border-gold/40 bg-gold-soft px-4 py-3">
          <div className="flex items-center justify-between gap-4">
            <span className="text-[11px] font-semibold text-gold">You • me</span>
            <span className="font-mono text-[11px] text-text-muted tabular-nums">
              {formatTimeUtc(msg.createdAt)}
            </span>
          </div>
          <div className="whitespace-pre-wrap text-sm text-text-primary">
            {msg.content}
          </div>
        </div>
      </div>
    );
  }

  const { diffCount, termCount, pendingDiffs } = artifactSummary;

  return (
    <div
      ref={(el) => onRegisterRef(msg.id, el)}
      className={cn(
        'flex items-start gap-3 rounded-lg transition-all',
        highlighted && 'ring-2 ring-gold/60 bg-gold-soft/15 p-2',
      )}
    >
      <div
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-slate-950 ring-2 ring-emerald-400"
        style={{ backgroundColor: msg.agentColor || '#F59E0B' }}
      >
        {(msg.agentName || 'AI').slice(0, 2).toUpperCase()}
      </div>

      <div className="flex max-w-3xl flex-1 flex-col gap-2.5 min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-text-primary">
            {msg.agentName || 'System'}
          </span>
          {msg.tokenUsage?.model && (
            <span className="rounded border border-border-hairline bg-bg-surface px-2 py-0.5 font-mono text-[11px] text-text-secondary">
              {msg.tokenUsage.model}
            </span>
          )}
          <span className="font-mono text-[11px] text-text-muted tabular-nums">
            {formatTimeUtc(msg.createdAt)}
          </span>
        </div>

        {msg.artifacts.length > 0 && (
          <details className="overflow-hidden rounded-md border border-border-hairline bg-bg-surface">
            <summary className="flex cursor-pointer items-center justify-between px-3.5 py-2 text-xs hover:bg-bg-interactive">
              <span className="flex items-center gap-2 font-medium text-text-primary">
                <CheckCircle2 className="h-3.5 w-3.5 text-status-success" />
                <span>
                  Agent Reasoning &amp; Tool Steps ({msg.artifacts.length} proposal
                  {msg.artifacts.length > 1 ? 's' : ''})
                </span>
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-text-muted" />
            </summary>
            <div className="flex flex-col gap-1 border-t border-border-subtle bg-bg-terminal px-3.5 py-2 font-mono text-[11px] text-slate-300 tabular-nums">
              {msg.artifacts.map((a, idx) => (
                <div key={a.id} className="flex items-center justify-between gap-2">
                  <span className="truncate">
                    {idx + 1}.{' '}
                    {a.kind === 'diff'
                      ? `propose_file_edit("${a.filePath}")`
                      : `propose_terminal_command("${a.command}")`}
                  </span>
                  <span className="shrink-0 text-status-success">{a.status}</span>
                </div>
              ))}
            </div>
          </details>
        )}

        {pendingDiffs.length > 1 && (
          <div className="flex items-center justify-between rounded-lg border border-gold/40 bg-gold-soft px-3 py-2 text-xs">
            <span className="font-medium text-text-primary">
              {t('dashboard.pendingEditsBanner', { count: pendingDiffs.length })}
            </span>
            <button
              type="button"
              onClick={() => void onAcceptAllPending(msg.id, pendingDiffs)}
              className="inline-flex items-center gap-1.5 rounded-md bg-gold px-2.5 py-1 text-[11px] font-semibold text-on-gold hover:bg-gold-hover"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              <span>{t('dashboard.acceptAllPending')}</span>
            </button>
          </div>
        )}

        <div className="rounded-lg border border-border-hairline bg-bg-surface px-4 py-3">
          <div className="whitespace-pre-wrap text-sm leading-relaxed text-text-secondary">
            {msg.content}
          </div>

          {(msg.tokenUsage || msg.artifacts.length > 0) && (
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border-subtle pt-2.5 font-mono text-[11px] tabular-nums">
              <span className="inline-flex items-center gap-1 rounded bg-status-success-soft px-2 py-0.5 text-status-success">
                <CheckCircle2 className="h-3 w-3" />
                <span>Diffs: {diffCount}</span>
              </span>
              <span className="inline-flex items-center gap-1 rounded bg-gold-soft px-2 py-0.5 text-gold">
                <TerminalIcon className="h-3 w-3" />
                <span>Commands: {termCount}</span>
              </span>
              {msg.tokenUsage?.totalTokens ? (
                <span className="inline-flex items-center gap-1 rounded border border-border-hairline bg-bg-canvas px-2 py-0.5 text-text-secondary">
                  <span>Tokens: {msg.tokenUsage.totalTokens.toLocaleString()}</span>
                </span>
              ) : null}
            </div>
          )}
        </div>

        {msg.artifacts.map((art) =>
          art.kind === 'diff' ? (
            <DiffCard key={art.id} artifact={art} onAction={handleDiffAction} />
          ) : (
            <TerminalCard key={art.id} artifact={art} onAction={handleTerminalAction} />
          ),
        )}
      </div>
    </div>
  );
});

interface ChatComposerProps {
  channel: string;
  activeAgentName?: string;
  squadAgents: Agent[];
  prompts: PromptTemplate[];
  composerCompact: boolean;
  isSending: boolean;
  starterDraft: { text: string; seq: number } | null;
  onSend: (text: string) => Promise<void>;
}

const ChatComposer: React.FC<ChatComposerProps> = React.memo(({
  channel,
  activeAgentName,
  squadAgents,
  prompts,
  composerCompact,
  isSending,
  starterDraft,
  onSend,
}) => {
  const { t } = useTranslation();
  const [prompt, setPrompt] = useState('');
  const [promptPickerOpen, setPromptPickerOpen] = useState(false);

  useEffect(() => {
    if (starterDraft) {
      setPrompt(starterDraft.text);
    }
  }, [starterDraft]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed || isSending) return;
    setPromptPickerOpen(false);
    try {
      await onSend(trimmed);
      setPrompt('');
    } catch {
      // Error toast handled by caller mutation
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="relative sticky bottom-0 border-t border-border-hairline bg-bg-surface/85 px-3 sm:px-6 py-3 backdrop-blur-md"
    >
      {promptPickerOpen && (
        <div className="mx-auto mb-2 max-w-4xl overflow-hidden rounded-lg border border-border-hairline bg-bg-surface shadow-2xl">
          <div className="flex items-center justify-between border-b border-border-subtle px-3 py-2 text-xs">
            <span className="font-semibold text-text-primary">
              {t('dashboard.promptsPickerTitle')}
            </span>
            <button
              type="button"
              onClick={() => setPromptPickerOpen(false)}
              className="text-text-muted hover:text-text-primary"
            >
              {t('common.close')}
            </button>
          </div>
          <div className="max-h-52 divide-y divide-border-subtle overflow-y-auto">
            {prompts.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setPrompt(p.content);
                  setPromptPickerOpen(false);
                }}
                className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-bg-interactive"
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-medium text-text-primary">{p.title}</div>
                  <div className="truncate text-[11px] text-text-muted">{p.description}</div>
                </div>
                <span className="shrink-0 rounded border border-border-hairline bg-bg-canvas px-2 py-0.5 font-mono text-[10px] text-gold">
                  {p.category}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="mx-auto flex max-w-4xl flex-col gap-2 rounded-xl border border-border-hairline bg-bg-elevated/90 p-2.5 focus-within:border-gold/60 focus-within:ring-1 focus-within:ring-gold/30 transition-all">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {channel === 'squad-group' &&
              squadAgents.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setPrompt((p) => (p ? `${p} @${a.name} ` : `@${a.name} `))}
                  className="rounded-md border border-border-hairline bg-bg-surface px-2 py-0.5 font-mono text-[11px] text-text-secondary hover:border-gold hover:text-gold"
                >
                  @{a.name}
                </button>
              ))}

            <button
              type="button"
              onClick={() => setPromptPickerOpen((v) => !v)}
              aria-expanded={promptPickerOpen}
              className={cn(
                'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] transition-colors',
                promptPickerOpen
                  ? 'border-gold bg-gold-soft text-gold'
                  : 'border-border-hairline bg-bg-surface text-text-secondary hover:border-gold hover:text-gold',
              )}
            >
              <MessageSquareText className="h-3 w-3" />
              <span>{t('dashboard.promptsButton')}</span>
            </button>
          </div>

          <span className="hidden sm:inline font-mono text-[10px] text-text-muted">
            {t('dashboard.composerHint')}
          </span>
        </div>

        <div className="flex items-end gap-2">
          <textarea
            rows={composerCompact ? 1 : 2}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleSubmit(e);
              }
            }}
            placeholder={
              channel === 'squad-group'
                ? t('dashboard.composerPlaceholderGroup')
                : t('dashboard.composerPlaceholderDirect', {
                    name: activeAgentName || 'agent',
                  })
            }
            className="min-h-[38px] flex-1 resize-none bg-transparent px-1.5 py-1 text-sm leading-relaxed text-text-primary placeholder:text-text-muted focus:outline-none"
          />
          <button
            type="submit"
            disabled={!prompt.trim() || isSending}
            aria-label={t('dashboard.sendMessage')}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gold text-on-gold hover:bg-gold-hover disabled:opacity-50"
          >
            <ArrowUp className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </form>
  );
});

export const WorkspaceCommandCenter: React.FC = () => {
  const { id: workspaceId = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { pushToast } = useToast();
  const { t } = useTranslation();
  const setAgentStatus = useAppStore((s) => s.setAgentStatus);
  const workspaceSidebarCollapsed = useAppStore((s) => s.workspaceSidebarCollapsed);
  const toggleWorkspaceSidebar = useAppStore((s) => s.toggleWorkspaceSidebar);
  const setWorkspaceSidebarCollapsed = useAppStore((s) => s.setWorkspaceSidebarCollapsed);
  const composerCompact = useAppStore((s) => s.composerCompact);
  const setSettingsOpen = useAppStore((s) => s.setSettingsOpen);

  const [channel, setChannel] = useState<string>('squad-group');
  const [starterDraft, setStarterDraft] = useState<{ text: string; seq: number } | null>(null);
  const [mobileLeftOpen, setMobileLeftOpen] = useState(false);
  const [rightOpen, setRightOpen] = useState(true);
  const [inspectorTab, setInspectorTab] = useState<'inspector' | 'terminal'>('inspector');
  const [turnIndex, setTurnIndex] = useState<number | null>(null);
  const [highlightedTurnId, setHighlightedTurnId] = useState<string | null>(null);
  const [streamingDraft, setStreamingDraft] = useState<{
    agentId: string;
    agentName: string;
    agentColor: string;
    text: string;
  } | null>(null);
  const [previewFile, setPreviewFile] = useState<{ path: string; content: string } | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const feedEndRef = useRef<HTMLDivElement>(null);
  const turnRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const channelRef = useRef(channel);
  channelRef.current = channel;
  const chunkBufferRef = useRef<{
    agentId: string;
    agentName: string;
    agentColor: string;
    text: string;
  } | null>(null);
  const rafIdRef = useRef<number | null>(null);

  const {
    data: wsData,
    isError: wsError,
    error: wsErrorObj,
    refetch: refetchWs,
  } = useQuery({
    queryKey: ['workspace', workspaceId],
    queryFn: () => api.getWorkspace(workspaceId),
    enabled: Boolean(workspaceId),
  });

  const { data: agentsData } = useQuery({
    queryKey: ['agents', workspaceId],
    queryFn: () => api.listAgents('', workspaceId),
    enabled: Boolean(workspaceId),
  });

  const { data: skillsData } = useQuery({
    queryKey: ['skills'],
    queryFn: () => api.listSkills(),
  });

  const { data: promptsData } = useQuery({
    queryKey: ['prompts'],
    queryFn: () => api.listPrompts(),
  });

  const { data: filesData } = useQuery({
    queryKey: ['workspace-files', workspaceId],
    queryFn: () => api.getFiles(workspaceId),
    enabled: Boolean(workspaceId),
  });

  const { data: messagesData } = useQuery({
    queryKey: ['workspace-messages', workspaceId, channel],
    queryFn: () => api.getMessages(workspaceId, channel),
    enabled: Boolean(workspaceId),
  });

  useEffect(() => {
    if (!workspaceId) return;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(
      `${proto}//${window.location.host}/ws?workspaceId=${encodeURIComponent(workspaceId)}`,
    );

    const flushBufferedChunk = () => {
      rafIdRef.current = null;
      const buffered = chunkBufferRef.current;
      if (!buffered) return;
      chunkBufferRef.current = null;
      setStreamingDraft((prev) => ({
        agentId: buffered.agentId,
        agentName: buffered.agentName,
        agentColor: buffered.agentColor,
        text: (prev && prev.agentId === buffered.agentId ? prev.text : '') + buffered.text,
      }));
    };

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as {
          type: string;
          workspaceId?: string;
          channel?: string;
          agentId?: string;
          agentName?: string;
          agentColor?: string;
          status?: 'idle' | 'thinking' | 'coding';
          delta?: string;
          message?: ChatMessage;
        };

        if (msg.type === 'agent:status' && msg.agentId && msg.status) {
          setAgentStatus(msg.agentId, msg.status);
        } else if (msg.type === 'chat:chunk' && msg.channel === channelRef.current && msg.delta) {
          const agentId = msg.agentId || '';
          const agentName = msg.agentName || 'Agent';
          const agentColor = msg.agentColor || '#F59E0B';
          const prevBuf = chunkBufferRef.current;
          chunkBufferRef.current = {
            agentId,
            agentName,
            agentColor,
            text: (prevBuf && prevBuf.agentId === agentId ? prevBuf.text : '') + msg.delta,
          };
          if (rafIdRef.current === null) {
            rafIdRef.current = requestAnimationFrame(flushBufferedChunk);
          }
        } else if (msg.type === 'chat:message' && msg.channel) {
          if (msg.channel === channelRef.current) {
            if (rafIdRef.current !== null) {
              cancelAnimationFrame(rafIdRef.current);
              rafIdRef.current = null;
            }
            chunkBufferRef.current = null;
            setStreamingDraft(null);
          }
          const queryKey = ['workspace-messages', workspaceId, msg.channel] as const;
          if (msg.message) {
            const incoming = msg.message;
            const existing = qc.getQueryData<{ messages: ChatMessage[] }>(queryKey);
            if (existing) {
              if (!existing.messages.some((m) => m.id === incoming.id)) {
                qc.setQueryData(queryKey, { messages: [...existing.messages, incoming] });
              }
            } else {
              void qc.invalidateQueries({ queryKey });
            }
          } else {
            void qc.invalidateQueries({ queryKey });
          }
        } else if (msg.type === 'fs:changed') {
          void qc.invalidateQueries({ queryKey: ['workspace-files', workspaceId] });
        }
      } catch {
        // ignore
      }
    };

    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      chunkBufferRef.current = null;
      ws.close();
    };
  }, [workspaceId, qc, setAgentStatus]);

  useEffect(() => {
    if (turnIndex === null) {
      feedEndRef.current?.scrollIntoView({ behavior: streamingDraft ? 'auto' : 'smooth' });
    }
  }, [messagesData?.messages?.length, streamingDraft, turnIndex]);

  const sendMutation = useMutation({
    mutationFn: (text: string) => api.sendChat(workspaceId, channelRef.current, text),
    onSuccess: () => {
      setTurnIndex(null);
      void qc.invalidateQueries({ queryKey: ['workspace-messages', workspaceId, channelRef.current] });
    },
    onError: (err: Error) => pushToast(err.message, 'error'),
  });


  const toggleSafetyMutation = useMutation({
    mutationFn: (nextMode: 'ask' | 'auto') =>
      api.updateSquad(workspaceId, { safetyMode: nextMode }),
    onSuccess: (_res, nextMode) => {
      void qc.invalidateQueries({ queryKey: ['workspace', workspaceId] });
      pushToast(
        nextMode === 'auto'
          ? t('dashboard.safetySwitchedAuto')
          : t('dashboard.safetySwitchedAsk'),
        'info',
      );
    },
    onError: (err: Error) => pushToast(err.message, 'error'),
  });


  const toggleSkillMutation = useMutation({
    mutationFn: (skillId: string) => {
      const current = wsData?.workspace.squadSkillIds || [];
      const next = current.includes(skillId)
        ? current.filter((s) => s !== skillId)
        : [...current, skillId];
      return api.updateSquad(workspaceId, { squadSkillIds: next });
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['workspace', workspaceId] }),
    onError: (err: Error) => pushToast(err.message, 'error'),
  });


  const overrideModelMutation = useMutation({
    mutationFn: (payload: { agentId: string; provider: string; model: string }) => {
      const current = wsData?.workspace.agentModelOverrides || {};
      return api.updateSquad(workspaceId, {
        agentModelOverrides: {
          ...current,
          [payload.agentId]: { provider: payload.provider, model: payload.model },
        },
      });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['workspace', workspaceId] });
      pushToast(t('dashboard.agentModelUpdated'), 'success');
    },
    onError: (err: Error) => pushToast(err.message, 'error'),
  });


  const ws = wsData?.workspace;
  const squadAgents = useMemo(() => {
    const all = agentsData?.agents || [];
    if (!ws?.squadAgentIds?.length) return all;
    const squadSet = new Set(ws.squadAgentIds);
    return all.filter((a) => squadSet.has(a.id));
  }, [agentsData?.agents, ws?.squadAgentIds]);

  const agentTurns = useMemo(
    () => (messagesData?.messages || []).filter((m) => m.senderType === 'agent'),
    [messagesData?.messages],
  );

  const effectiveTurn =
    turnIndex !== null && turnIndex < agentTurns.length
      ? turnIndex
      : Math.max(0, agentTurns.length - 1);

  const handleSelectTurn = useCallback(
    (idx: number) => {
      setTurnIndex(idx);
      const target = agentTurns[idx];
      if (target) {
        setHighlightedTurnId(target.id);
        turnRefs.current[target.id]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(() => setHighlightedTurnId((curr) => (curr === target.id ? null : curr)), 1800);
      }
    },
    [agentTurns],
  );

  const tokenTotals = useMemo(() => {
    let total = 0;
    for (const m of messagesData?.messages || []) {
      if (m.tokenUsage?.totalTokens) total += m.tokenUsage.totalTokens;
    }
    return total;
  }, [messagesData?.messages]);

  const activeAgentObj = useMemo(
    () => squadAgents.find((a) => a.id === channel),
    [squadAgents, channel],
  );

  const openFilePreview = useCallback(
    async (filePath: string) => {
      try {
        const res = await api.readFile(workspaceId, filePath);
        setPreviewFile(res);
      } catch (err) {
        pushToast(err instanceof Error ? err.message : 'Unable to open file', 'error');
      }
    },
    [workspaceId, pushToast],
  );

  const registerTurnRef = useCallback((id: string, el: HTMLDivElement | null) => {
    turnRefs.current[id] = el;
  }, []);

  const handleDiffAction = useCallback(
    async (messageId: string, artifactId: string, action: 'accept' | 'reject') => {
      try {
        await api.actOnDiff(workspaceId, messageId, artifactId, action);
        pushToast(
          action === 'accept' ? 'Patch written to disk' : 'Patch rejected',
          action === 'accept' ? 'success' : 'info',
        );
        void qc.invalidateQueries({
          queryKey: ['workspace-messages', workspaceId, channelRef.current],
        });
        void qc.invalidateQueries({
          queryKey: ['workspace-files', workspaceId],
        });
      } catch (err) {
        pushToast(err instanceof Error ? err.message : 'Diff action failed', 'error');
      }
    },
    [workspaceId, qc, pushToast],
  );

  const handleAcceptAllPending = useCallback(
    async (messageId: string, pending: DiffArtifact[]) => {
      try {
        for (const art of pending) {
          await api.actOnDiff(workspaceId, messageId, art.id, 'accept');
        }
        pushToast(t('dashboard.patchWritten'), 'success');
        void qc.invalidateQueries({
          queryKey: ['workspace-messages', workspaceId, channelRef.current],
        });
        void qc.invalidateQueries({ queryKey: ['workspace-files', workspaceId] });
      } catch (err) {
        pushToast(err instanceof Error ? err.message : t('errors.diffActionFailed'), 'error');
      }
    },
    [workspaceId, qc, pushToast, t],
  );

  const handleTerminalAction = useCallback(
    async (messageId: string, artifactId: string, action: 'run' | 'skip') => {
      try {
        await api.actOnTerminal(workspaceId, messageId, artifactId, action);
        pushToast(
          action === 'run' ? 'Command executed' : 'Command skipped',
          action === 'run' ? 'success' : 'info',
        );
        void qc.invalidateQueries({
          queryKey: ['workspace-messages', workspaceId, channelRef.current],
        });
      } catch (err) {
        pushToast(err instanceof Error ? err.message : 'Command execution failed', 'error');
      }
    },
    [workspaceId, qc, pushToast],
  );

  const handleSendText = useCallback(
    async (text: string) => {
      await sendMutation.mutateAsync(text);
    },
    [sendMutation],
  );

  const rescanMutation = useMutation({
    mutationFn: () => api.rescanWorkspace(workspaceId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['workspace', workspaceId] });
      void qc.invalidateQueries({ queryKey: ['workspace-files', workspaceId] });
      pushToast(t('dashboard.workspaceRescanned'), 'success');
    },
    onError: (err: Error) => pushToast(err.message, 'error'),
  });

  const clearChannelMutation = useMutation({
    mutationFn: () => api.clearMessages(workspaceId, channel),
    onSuccess: () => {
      setConfirmClearOpen(false);
      setTurnIndex(null);
      void qc.invalidateQueries({ queryKey: ['workspace-messages', workspaceId, channel] });
      pushToast(t('dashboard.clearedChannelToast', { channel }), 'info');
    },
    onError: (err: Error) => pushToast(err.message, 'error'),
  });

  const handleExpandSidebar = useCallback(
    () => setWorkspaceSidebarCollapsed(false),
    [setWorkspaceSidebarCollapsed],
  );
  const handleOpenSetup = useCallback(
    () => navigate(`/workspace/${workspaceId}/setup`),
    [navigate, workspaceId],
  );
  const handleCloseInspector = useCallback(() => setRightOpen(false), []);
  const handleToggleSkill = useCallback(
    (skillId: string) => toggleSkillMutation.mutate(skillId),
    [toggleSkillMutation],
  );
  const handleOverrideModel = useCallback(
    (payload: { agentId: string; provider: string; model: string }) =>
      overrideModelMutation.mutate(payload),
    [overrideModelMutation],
  );

  const handleSelectChannel = useCallback((nextChannel: string) => {
    setChannel(nextChannel);
    setTurnIndex(null);
    setStreamingDraft(null);
    setMobileLeftOpen(false);
  }, []);

  if (wsError) {
    return (
      <div className="mx-auto max-w-2xl p-6">
        <QueryErrorState
          title="Unable to load workspace"
          error={wsErrorObj}
          onRetry={() => refetchWs()}
        />
      </div>
    );
  }

  const handleExportMarkdown = () => {
    const msgs = messagesData?.messages ?? [];
    if (msgs.length === 0) {
      pushToast(t('dashboard.noMessagesToExport'), 'info');
      return;
    }
    const md = [
      `# ${ws?.name || 'PadAI'} — ${channel === 'squad-group' ? '#squad-group' : `@${activeAgentObj?.name || channel}`}`,
      '',
      ...msgs.map(
        (m) =>
          `## ${m.senderType === 'user' ? 'You' : m.agentName || 'System'} (${formatTimeUtc(m.createdAt)})\n\n${m.content}\n`,
      ),
    ].join('\n');
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(ws?.name || 'padai').replace(/[^a-z0-9-_]/gi, '_')}-${channel}.md`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast(t('dashboard.exportedMarkdown'), 'success');
  };

  return (
    <div className="relative flex h-full w-full overflow-hidden">
      {/* Desktop Collapsible Inner Workspace Pane (252px <-> 54px with docked half-pill) */}
      <aside
        className={cn(
          'relative hidden lg:block h-full shrink-0 border-r border-border-hairline bg-bg-surface transition-[width] duration-200 ease-out',
          workspaceSidebarCollapsed ? 'w-[54px]' : 'w-[252px]',
        )}
      >
        <WorkspaceSidebarPane
          collapsed={workspaceSidebarCollapsed}
          onToggleCollapse={toggleWorkspaceSidebar}
          onExpand={handleExpandSidebar}
          channel={channel}
          onSelectChannel={handleSelectChannel}
          squadAgents={squadAgents}
          filesTree={filesData?.tree || []}
          onSelectFile={openFilePreview}
          onOpenSetup={handleOpenSetup}
        />
      </aside>

      {/* Mobile/Tablet Left Slide-Over Drawer */}
      {mobileLeftOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="w-[270px] border-r border-border-hairline bg-bg-surface shadow-2xl">
            <WorkspaceSidebarPane
              isMobileDrawer
              collapsed={false}
              onToggleCollapse={() => {}}
              onCloseMobile={() => setMobileLeftOpen(false)}
              channel={channel}
              onSelectChannel={handleSelectChannel}
              squadAgents={squadAgents}
              filesTree={filesData?.tree || []}
              onSelectFile={openFilePreview}
              onOpenSetup={() => {
                setMobileLeftOpen(false);
                navigate(`/workspace/${workspaceId}/setup`);
              }}
            />
          </div>
          <div
            aria-hidden="true"
            className="flex-1 bg-black/50"
            onClick={() => setMobileLeftOpen(false)}
          />
        </div>
      )}

      {/* Center Pane: Unified Chat & Execution Stream */}
      <section className="flex min-w-0 flex-1 flex-col bg-bg-canvas">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-hairline bg-bg-surface px-3 sm:px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileLeftOpen(true)}
              aria-label="Open channels and files"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-border-hairline text-text-secondary hover:bg-bg-interactive lg:hidden"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>

            <span className="rounded-full border border-gold/40 bg-gold-soft px-3 py-0.5 font-mono text-xs font-medium text-gold">
              {channel === 'squad-group'
                ? '# squad-group'
                : `@${activeAgentObj?.name || channel}`}
            </span>

            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-border-hairline bg-status-success-soft px-2.5 py-0.5 text-[11px] font-medium leading-relaxed text-status-success">
              <span className="h-1.5 w-1.5 rounded-full bg-status-success" />
              <span>{t('dashboard.localRepoWatching')}</span>
            </span>

            {filesData?.branch && (
              <span
                className="hidden md:inline-flex items-center gap-1 rounded-full border border-border-hairline bg-bg-elevated px-2.5 py-0.5 font-mono text-[11px] text-text-secondary"
                title={t('dashboard.gitBranchTitle', { branch: filesData.branch })}
              >
                <GitBranch className="h-3 w-3 text-gold" aria-hidden="true" />
                <span>{filesData.branch}</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <div className="hidden md:flex -space-x-1.5">
              {squadAgents.map((a) => (
                <div
                  key={a.id}
                  title={`${a.name} (${a.roleTitle})`}
                  className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-bg-surface text-[10px] font-bold text-slate-950"
                  style={{ backgroundColor: a.avatarColor }}
                >
                  {a.name[0]}
                </div>
              ))}
            </div>

            <span
              className="hidden md:inline-flex items-center gap-1 rounded-full border border-border-hairline bg-bg-elevated px-2.5 py-1 font-mono text-[11px] text-text-muted tabular-nums"
              title={t('dashboard.channelTokenUsage')}
            >
              {t('dashboard.tokensCount', {
                count: tokenTotals.toLocaleString(),
              })}
            </span>

            <button
              type="button"
              onClick={() =>
                toggleSafetyMutation.mutate(ws?.safetyMode === 'auto' ? 'ask' : 'auto')
              }
              className={cn(
                'flex min-h-[34px] items-center gap-1.5 rounded-full border px-3 text-xs font-medium leading-relaxed transition-colors',
                ws?.safetyMode === 'auto'
                  ? 'border-gold/50 bg-gold-soft text-gold'
                  : 'border-border-hairline bg-status-success-soft text-status-success',
              )}
              title={t('dashboard.toggleSafetyTooltip')}
            >
              {ws?.safetyMode === 'auto' ? (
                <>
                  <Zap className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{t('dashboard.autoApply')}</span>
                </>
              ) : (
                <>
                  <Shield className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{t('dashboard.askBeforeEditing')}</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={rescanMutation.isPending}
              onClick={() => rescanMutation.mutate()}
              aria-label={t('common.rescan')}
              title={t('common.rescan')}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-border-hairline bg-bg-elevated text-text-secondary hover:border-gold/50 hover:text-gold disabled:opacity-50"
            >
              <RefreshCw
                className={cn('h-3.5 w-3.5', rescanMutation.isPending && 'animate-spin')}
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              onClick={handleExportMarkdown}
              aria-label={t('common.exportMd')}
              title={t('common.exportMd')}
              className="hidden sm:flex h-8 w-8 items-center justify-center rounded-full border border-border-hairline bg-bg-elevated text-text-secondary hover:border-gold/50 hover:text-gold"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              disabled={(messagesData?.messages ?? []).length === 0}
              onClick={() => setConfirmClearOpen(true)}
              aria-label={t('dashboard.clearChannelAction')}
              title={t('dashboard.clearChannelAction')}
              className="hidden sm:flex h-8 w-8 items-center justify-center rounded-full border border-border-hairline bg-bg-elevated text-text-secondary hover:border-rose-500/50 hover:text-status-danger disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label={t('navigation.openSettings')}
              title={`${t('navigation.openSettings')} (⌘,)`}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-border-hairline bg-bg-elevated text-text-secondary hover:border-gold/50 hover:text-gold"
            >
              <Settings className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Conversational Timeline */}
        <div className="flex-1 space-y-5 overflow-y-auto px-3 sm:px-6 py-5">
          {(messagesData?.messages || []).length === 0 && !streamingDraft && (
            <div className="mx-auto mt-10 max-w-lg rounded-2xl border border-border-hairline bg-bg-surface p-6 text-center shadow-sm">
              <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-gold/40 bg-gold-soft text-gold">
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              </div>
              <p className="font-[var(--font-display)] text-base font-semibold leading-relaxed text-text-primary">
                {t('dashboard.squadReadyTitle', { name: ws?.name || 'PadAI' })}
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-text-secondary">
                {t('dashboard.squadReadyHint')}
              </p>

              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {[
                  t('dashboard.starterArchitecture'),
                  t('dashboard.starterAudit'),
                  t('dashboard.starterTests'),
                ].map((starter) => (
                  <button
                    key={starter}
                    type="button"
                    onClick={() => setStarterDraft((prev) => ({ text: starter, seq: (prev?.seq ?? 0) + 1 }))}
                    className="rounded-full border border-border-hairline bg-bg-elevated px-3 py-1.5 text-[11px] font-medium text-text-secondary hover:border-gold/50 hover:text-gold transition-colors"
                  >
                    {starter}
                  </button>
                ))}
              </div>
            </div>
          )}

          {(messagesData?.messages || []).map((msg) => (
            <ChatMessageRow
              key={msg.id}
              msg={msg}
              highlighted={highlightedTurnId === msg.id}
              onRegisterRef={registerTurnRef}
              onAcceptAllPending={handleAcceptAllPending}
              onDiffAction={handleDiffAction}
              onTerminalAction={handleTerminalAction}
            />
          ))}

          {streamingDraft && (
            <div className="flex items-start gap-3">
              <div
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-slate-950 ring-2 ring-gold"
                style={{ backgroundColor: streamingDraft.agentColor }}
              >
                {streamingDraft.agentName.slice(0, 2).toUpperCase()}
              </div>
              <div className="max-w-3xl flex-1 rounded-lg border border-gold/50 bg-bg-surface px-4 py-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-text-primary">
                  <span>{streamingDraft.agentName}</span>
                  <span className="animate-pulse font-mono text-[10px] text-gold">
                    {t('dashboard.thinkingStatus')}
                  </span>
                </div>
                <div className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-text-secondary">
                  {streamingDraft.text}
                </div>
              </div>
            </div>
          )}
          <div ref={feedEndRef} />
        </div>

        {/* Floating Translucent Bottom Composer + /Prompts Quick Insert */}
        <ChatComposer
          channel={channel}
          activeAgentName={activeAgentObj?.name}
          squadAgents={squadAgents}
          prompts={promptsData?.prompts || []}
          composerCompact={composerCompact}
          isSending={sendMutation.isPending}
          starterDraft={starterDraft}
          onSend={handleSendText}
        />
      </section>

      {/* Right Pane: Expanded Stage (320px) OR Slim 44px Vertical Icon Dock */}
      {rightOpen ? (
        <>
          <aside className="hidden lg:block w-[320px] shrink-0 border-l border-border-hairline bg-bg-surface">
            <InspectorPanel
              workspaceId={workspaceId}
              workspace={ws}
              inspectorTab={inspectorTab}
              setInspectorTab={setInspectorTab}
              onClose={handleCloseInspector}
              turnCount={agentTurns.length}
              effectiveTurn={effectiveTurn}
              onSelectTurn={handleSelectTurn}
              tokenTotals={tokenTotals}
              skills={skillsData?.skills || []}
              squadAgents={squadAgents}
              onToggleSkill={handleToggleSkill}
              onOverrideModel={handleOverrideModel}
            />
          </aside>
          <aside className="fixed inset-y-0 right-0 z-40 w-[310px] border-l border-border-hairline bg-bg-surface shadow-2xl lg:hidden">
            <InspectorPanel
              workspaceId={workspaceId}
              workspace={ws}
              inspectorTab={inspectorTab}
              setInspectorTab={setInspectorTab}
              onClose={handleCloseInspector}
              turnCount={agentTurns.length}
              effectiveTurn={effectiveTurn}
              onSelectTurn={handleSelectTurn}
              tokenTotals={tokenTotals}
              skills={skillsData?.skills || []}
              squadAgents={squadAgents}
              onToggleSkill={handleToggleSkill}
              onOverrideModel={handleOverrideModel}
            />
          </aside>
        </>
      ) : (
        <aside
          aria-label="Execution Stage Dock"
          className="flex w-[44px] shrink-0 flex-col items-center gap-3 border-l border-border-hairline bg-bg-surface py-3"
        >
          <button
            type="button"
            onClick={() => {
              setInspectorTab('inspector');
              setRightOpen(true);
            }}
            aria-label="Open Squad Inspector"
            title="Squad Inspector"
            className="flex h-8 w-8 items-center justify-center rounded text-text-secondary hover:bg-bg-interactive hover:text-gold"
          >
            <Sparkles className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setInspectorTab('terminal');
              setRightOpen(true);
            }}
            aria-label="Open Terminal"
            title="Terminal"
            className="flex h-8 w-8 items-center justify-center rounded text-text-secondary hover:bg-bg-interactive hover:text-gold"
          >
            <TerminalIcon className="h-4 w-4" />
          </button>
        </aside>
      )}

      {/* Accessible File Preview Modal */}
      <Modal
        open={Boolean(previewFile)}
        onClose={() => setPreviewFile(null)}
        title={previewFile?.path || ''}
        subtitle="Workspace file preview"
        maxWidthClass="max-w-3xl"
      >
        <pre className="flex-1 overflow-auto bg-bg-terminal p-4 font-mono text-xs leading-5 text-slate-200">
          {previewFile?.content}
        </pre>
      </Modal>

      <ConfirmDialog
        open={confirmClearOpen}
        title={t('dashboard.clearChannelTitle')}
        description={t('dashboard.clearChannelDesc', {
          channel: channel === 'squad-group' ? '#squad-group' : `@${activeAgentObj?.name || channel}`,
          workspace: ws?.name || 'PadAI',
        })}
        confirmLabel={t('dashboard.clearChannelAction')}
        busy={clearChannelMutation.isPending}
        onConfirm={() => clearChannelMutation.mutate()}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </div>
  );
};
