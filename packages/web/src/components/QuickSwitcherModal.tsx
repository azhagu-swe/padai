import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  BookOpen,
  Bot,
  FolderKanban,
  KeyRound,
  MessageSquareText,
  Moon,
  ScrollText,
  Search,
  Settings,
  Sparkles,
  Sun,
  Waves,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { api } from '@/lib/api';
import { useAppStore } from '@/store/useAppStore';

export const QuickSwitcherModal: React.FC = () => {
  const { quickSwitcherOpen, setQuickSwitcherOpen, setSettingsOpen, setTheme, theme } =
    useAppStore();
  const [query, setQuery] = useState('');
  const navigate = useNavigate();

  const { data: wsData } = useQuery({
    queryKey: ['workspaces'],
    queryFn: api.listWorkspaces,
    enabled: quickSwitcherOpen,
  });

  useEffect(() => {
    if (!quickSwitcherOpen) {
      setQuery('');
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setQuickSwitcherOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [quickSwitcherOpen, setQuickSwitcherOpen]);

  if (!quickSwitcherOpen) return null;

  const actions = [
    {
      id: 'ws',
      label: 'Workspace Initialize',
      hint: '/workspace',
      icon: FolderKanban,
      run: () => navigate('/workspace'),
    },
    {
      id: 'agents',
      label: 'Agents Manager',
      hint: '/agents',
      icon: Bot,
      run: () => navigate('/agents'),
    },
    {
      id: 'skills',
      label: 'Skills Manager',
      hint: '/skills',
      icon: Sparkles,
      run: () => navigate('/skills'),
    },
    {
      id: 'prompts',
      label: 'Prompt Library',
      hint: '/prompts',
      icon: MessageSquareText,
      run: () => navigate('/prompts'),
    },
    {
      id: 'keys',
      label: 'BYOK Keys Vault',
      hint: '/keys',
      icon: KeyRound,
      run: () => navigate('/keys'),
    },
    {
      id: 'docs',
      label: 'Documentation Reader',
      hint: '/docs',
      icon: BookOpen,
      run: () => navigate('/docs'),
    },
    {
      id: 'settings',
      label: 'Open Application Settings',
      hint: '⌘,',
      icon: Settings,
      run: () => setSettingsOpen(true),
    },
    {
      id: 'theme-dark',
      label: 'Theme: Dark (Deep Obsidian)',
      hint: theme === 'dark' ? 'Active' : 'Theme',
      icon: Moon,
      run: () => setTheme('dark'),
    },
    {
      id: 'theme-light',
      label: 'Theme: Light (Crisp Studio)',
      hint: theme === 'light' ? 'Active' : 'Theme',
      icon: Sun,
      run: () => setTheme('light'),
    },
    {
      id: 'theme-abyss',
      label: 'Theme: Abyss (Deep Trench Navy)',
      hint: theme === 'abyss' ? 'Active' : 'Theme',
      icon: Waves,
      run: () => setTheme('abyss'),
    },
    {
      id: 'theme-paper',
      label: 'Theme: Paper (Warm Editorial)',
      hint: theme === 'paper' ? 'Active' : 'Theme',
      icon: ScrollText,
      run: () => setTheme('paper'),
    },
    ...(wsData?.workspaces || []).map((w) => ({
      id: w.id,
      label: `Open Workspace: ${w.name}`,
      hint: w.rootPath,
      icon: FolderKanban,
      run: () => navigate(`/workspace/${w.id}`),
    })),
  ].filter(
    (item) =>
      item.label.toLowerCase().includes(query.toLowerCase()) ||
      item.hint.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 p-4 pt-20 backdrop-blur-xs"
      onClick={() => setQuickSwitcherOpen(false)}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-xl border border-border-hairline bg-bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-border-hairline px-3.5 py-3">
          <Search className="h-4 w-4 text-text-muted" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to workspace, agents, themes, or settings..."
            className="flex-1 bg-transparent text-sm text-text-primary placeholder:text-text-muted focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setQuickSwitcherOpen(false)}
            aria-label="Close quick switcher"
            className="rounded p-1 text-text-muted hover:bg-bg-interactive hover:text-text-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-1.5">
          {actions.length === 0 ? (
            <p className="px-3 py-6 text-center text-xs text-text-muted">No matching commands</p>
          ) : (
            actions.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    item.run();
                    setQuickSwitcherOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm hover:bg-bg-interactive transition-colors"
                >
                  <span className="flex items-center gap-2.5 text-text-primary">
                    <Icon className="h-4 w-4 text-gold" />
                    <span>{item.label}</span>
                  </span>
                  <span className="ml-3 max-w-[180px] truncate font-mono text-[11px] text-text-muted">
                    {item.hint}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
