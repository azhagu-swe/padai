import React from 'react';
import { ChevronLeft, ChevronRight, FolderTree, Hash, SlidersHorizontal, X } from 'lucide-react';
import { FileTreePanel } from '@/components/workspace/FileTreePanel';
import { useTranslation } from '@/i18n/useTranslation';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import type { Agent, FileTreeNode } from '@/types/padai';

interface WorkspaceSidebarPaneProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  onExpand?: () => void;
  isMobileDrawer?: boolean;
  onCloseMobile?: () => void;
  channel: string;
  onSelectChannel: (channel: string) => void;
  squadAgents: Agent[];
  agentStatuses?: Record<string, 'idle' | 'thinking' | 'coding'>;
  filesTree: FileTreeNode[];
  onSelectFile: (filePath: string) => void;
  onOpenSetup: () => void;
}

export const WorkspaceSidebarPane: React.FC<WorkspaceSidebarPaneProps> = React.memo(({
  collapsed,
  onToggleCollapse,
  onExpand,
  isMobileDrawer = false,
  onCloseMobile,
  channel,
  onSelectChannel,
  squadAgents,
  agentStatuses: propAgentStatuses,
  filesTree,
  onSelectFile,
  onOpenSetup,
}) => {
  const { t } = useTranslation();
  const storeAgentStatuses = useAppStore((s) => s.agentStatuses);
  const agentStatuses = propAgentStatuses ?? storeAgentStatuses;
  const effectiveCollapsed = isMobileDrawer ? false : collapsed;

  return (
    <div className="relative flex h-full flex-col overflow-hidden bg-bg-surface">
      {/* Docked Half-Pill Collapse / Expand Tab (matches outer AppShell control) */}
      {!isMobileDrawer && (
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={effectiveCollapsed ? t('dashboard.expandExplorer') : t('dashboard.collapseExplorer')}
          title={effectiveCollapsed ? t('dashboard.expandExplorer') : t('dashboard.collapseExplorer')}
          className="absolute right-0 top-5 z-30 hidden lg:flex h-8 w-5 items-center justify-center rounded-l-full rounded-r-none border border-r-0 border-border-hairline bg-bg-elevated shadow-md hover:bg-bg-interactive text-gold after:content-[''] after:absolute after:-inset-2 after:rounded-l-full"
        >
          {effectiveCollapsed ? (
            <ChevronRight className="h-3.5 w-3.5 translate-x-0.5" aria-hidden="true" />
          ) : (
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>
      )}

      {/* Rail Header (deduplicated: no redundant repo title/path since AppShell shows it) */}
      <div
        className={cn(
          'flex h-12 shrink-0 items-center border-b border-border-hairline',
          effectiveCollapsed ? 'justify-center px-2' : 'justify-between px-3 pr-7',
        )}
      >
        {!effectiveCollapsed ? (
          <>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
              {t('dashboard.explorerSquad')}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onOpenSetup}
                aria-label="Configure workspace squad"
                title="Workspace Squad Setup"
                className="flex h-7 w-7 items-center justify-center rounded-lg text-text-muted hover:bg-bg-interactive hover:text-gold"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              {isMobileDrawer && onCloseMobile && (
                <button
                  type="button"
                  onClick={onCloseMobile}
                  aria-label="Close workspace drawer"
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-text-muted hover:bg-bg-interactive hover:text-text-primary lg:hidden"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </>
        ) : (
          <button
            type="button"
            onClick={onOpenSetup}
            aria-label="Workspace Squad Setup"
            title="Workspace Squad Setup"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-text-muted hover:bg-bg-interactive hover:text-gold"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {effectiveCollapsed ? (
        /* Compact Collapsed Icon Rail (54px) */
        <div className="flex flex-1 flex-col items-center gap-2.5 overflow-y-auto py-3">
          <button
            type="button"
            onClick={() => onSelectChannel('squad-group')}
            aria-label="Open #squad-group channel"
            title="#squad-group"
            className={cn(
              'flex h-9 w-9 items-center justify-center rounded-xl border transition-colors',
              channel === 'squad-group'
                ? 'border-gold/50 bg-gold-soft text-gold'
                : 'border-transparent text-text-secondary hover:bg-bg-interactive hover:text-text-primary',
            )}
          >
            <Hash className="h-4 w-4" aria-hidden="true" />
          </button>

          <div className="h-px w-6 bg-border-hairline" />

          {squadAgents.map((agent) => {
            const st = agentStatuses[agent.id] || 'idle';
            const active = channel === agent.id;
            return (
              <button
                key={agent.id}
                type="button"
                onClick={() => onSelectChannel(agent.id)}
                aria-label={`Direct message @${agent.name}`}
                title={`@${agent.name} (${st === 'idle' ? 'ready' : st})`}
                className={cn(
                  'relative flex h-9 w-9 items-center justify-center rounded-xl border transition-colors',
                  active
                    ? 'border-gold/50 bg-gold-soft'
                    : 'border-transparent hover:bg-bg-interactive',
                )}
              >
                <span
                  className={cn(
                    'flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold text-slate-950',
                    st === 'coding' && 'ring-2 ring-status-info animate-pulse',
                    st === 'thinking' && 'ring-2 ring-gold animate-pulse',
                  )}
                  style={{ backgroundColor: agent.avatarColor }}
                >
                  {agent.name.slice(0, 2).toUpperCase()}
                </span>
              </button>
            );
          })}

          <div className="h-px w-6 bg-border-hairline" />

          <button
            type="button"
            onClick={() => onExpand?.()}
            aria-label="Expand Explorer for Repository Files"
            title="Repository Files (Expand)"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-text-secondary hover:bg-bg-interactive hover:text-gold"
          >
            <FolderTree className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ) : (
        /* Full Expanded Explorer + Channels */
        <>
          <div className="shrink-0 border-b border-border-hairline p-2.5">
            <p className="px-2 text-[10px] font-semibold uppercase tracking-wider text-text-muted">
              {t('dashboard.channels')}
            </p>
            <button
              type="button"
              onClick={() => onSelectChannel('squad-group')}
              className={cn(
                'mt-1.5 flex min-h-[38px] w-full items-center gap-2 rounded-lg px-2.5 text-xs font-medium transition-colors',
                channel === 'squad-group'
                  ? 'border border-gold/40 bg-gold-soft text-gold'
                  : 'border border-transparent text-text-secondary hover:bg-bg-interactive hover:text-text-primary',
              )}
            >
              <Hash className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>squad-group</span>
            </button>

            <p className="mt-3.5 px-2 text-[10px] font-semibold uppercase tracking-wider text-text-muted">
              {t('dashboard.directAgents')}
            </p>
            <div className="mt-1 space-y-0.5">
              {squadAgents.map((agent) => {
                const st = agentStatuses[agent.id] || 'idle';
                const active = channel === agent.id;
                return (
                  <button
                    key={agent.id}
                    type="button"
                    onClick={() => onSelectChannel(agent.id)}
                    className={cn(
                      'flex min-h-[38px] w-full items-center justify-between rounded-lg px-2.5 text-xs transition-colors',
                      active
                        ? 'border border-gold/40 bg-gold-soft text-gold'
                        : 'border border-transparent text-text-secondary hover:bg-bg-interactive hover:text-text-primary',
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: agent.avatarColor }}
                      />
                      <span className="truncate font-medium">@{agent.name}</span>
                    </span>
                    <span
                      className={cn(
                        'rounded-full px-1.5 py-0.5 font-mono text-[9px] uppercase',
                        st === 'thinking' && 'bg-gold-soft text-gold animate-pulse',
                        st === 'coding' && 'bg-gold-soft text-status-info animate-pulse',
                        st === 'idle' && 'text-status-success',
                      )}
                    >
                      {st === 'idle' ? t('common.ready') : st}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-2.5">
            <p className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-wider text-text-muted">
              {t('dashboard.repositoryFiles')}
            </p>
            <FileTreePanel nodes={filesTree} onSelectFile={onSelectFile} />
          </div>
        </>
      )}
    </div>
  );
});
