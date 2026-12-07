import React from 'react';
import {
  BookOpen,
  Bot,
  Check,
  FolderKanban,
  KeyRound,
  MessageSquareText,
  Palette,
  PanelLeft,
  Settings,
  Sparkles,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Modal } from '@/components/ui/Modal';
import { cn } from '@/lib/utils';
import { useAppStore, type ThemeMode } from '@/store/useAppStore';

interface ThemeCardSpec {
  id: ThemeMode;
  label: string;
  subtitle: string;
  canvas: string;
  surface: string;
  accent: string;
  ink: string;
}

const THEME_CARDS: ThemeCardSpec[] = [
  {
    id: 'dark',
    label: 'Dark',
    subtitle: 'Deep Obsidian',
    canvas: '#0A0E17',
    surface: '#111827',
    accent: '#F59E0B',
    ink: '#F8FAFC',
  },
  {
    id: 'light',
    label: 'Light',
    subtitle: 'Crisp Studio',
    canvas: '#F8FAFC',
    surface: '#FFFFFF',
    accent: '#D97706',
    ink: '#0F172A',
  },
  {
    id: 'abyss',
    label: 'Abyss',
    subtitle: 'Deep Trench Navy',
    canvas: '#050816',
    surface: '#0B1126',
    accent: '#38BDF8',
    ink: '#E2E8F0',
  },
  {
    id: 'paper',
    label: 'Paper',
    subtitle: 'Warm Editorial',
    canvas: '#F3EDE2',
    surface: '#FCF9F2',
    accent: '#B45309',
    ink: '#241E18',
  },
];

export const SettingsModal: React.FC = () => {
  const navigate = useNavigate();
  const {
    settingsOpen,
    setSettingsOpen,
    theme,
    setTheme,
    sidebarCollapsed,
    toggleSidebar,
    workspaceSidebarCollapsed,
    toggleWorkspaceSidebar,
    composerCompact,
    setComposerCompact,
  } = useAppStore();

  const jumpTo = (path: string) => {
    setSettingsOpen(false);
    navigate(path);
  };

  return (
    <Modal
      open={settingsOpen}
      onClose={() => setSettingsOpen(false)}
      title="Application Settings"
      subtitle="Appearance, workspace rails, and quick setup (⌘,)"
      icon={<Settings className="h-4 w-4 text-gold" />}
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-6 overflow-y-auto p-5">
        {/* Theme Mode Picker */}
        <section>
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-text-muted">
              <Palette className="h-3.5 w-3.5 text-gold" />
              <span>Color Theme</span>
            </div>
            <span className="font-mono text-[11px] text-text-muted capitalize">
              Active: {theme}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {THEME_CARDS.map((card) => {
              const active = theme === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => setTheme(card.id)}
                  aria-pressed={active}
                  className={cn(
                    'group relative flex flex-col gap-2 rounded-xl border p-2.5 text-left transition-all',
                    active
                      ? 'border-gold bg-gold-soft ring-1 ring-gold/40'
                      : 'border-border-hairline bg-bg-elevated hover:border-gold/50',
                  )}
                >
                  {/* Mini surface swatch preview */}
                  <div
                    className="flex h-12 w-full flex-col justify-between rounded-lg border border-black/15 p-1.5"
                    style={{ backgroundColor: card.canvas }}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className="h-2 w-8 rounded-full"
                        style={{ backgroundColor: card.ink, opacity: 0.85 }}
                      />
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: card.accent }}
                      />
                    </div>
                    <div
                      className="h-4 w-full rounded"
                      style={{ backgroundColor: card.surface }}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-1">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-text-primary">{card.label}</div>
                      <div className="truncate text-[10px] text-text-muted">{card.subtitle}</div>
                    </div>
                    {active && (
                      <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-gold text-on-gold">
                        <Check className="h-2.5 w-2.5" />
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Layout & Navigation Preferences */}
        <section className="space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-text-muted">
            <PanelLeft className="h-3.5 w-3.5 text-gold" />
            <span>Workspace Layout</span>
          </div>

          <div className="divide-y divide-border-subtle rounded-xl border border-border-hairline bg-bg-elevated">
            <label className="flex cursor-pointer items-center justify-between gap-4 px-3.5 py-3">
              <div>
                <div className="text-xs font-medium text-text-primary">
                  Collapse Outer Navigation Rail
                </div>
                <div className="text-[11px] text-text-muted">
                  Show compact icon rail (70px) for maximum canvas width
                </div>
              </div>
              <input
                type="checkbox"
                checked={sidebarCollapsed}
                onChange={toggleSidebar}
                className="h-4 w-4 accent-[var(--padai-gold)]"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-4 px-3.5 py-3">
              <div>
                <div className="text-xs font-medium text-text-primary">
                  Collapse Inner Workspace Explorer
                </div>
                <div className="text-[11px] text-text-muted">
                  Keep Channels, Direct Agents, and Files collapsed inside workspace
                </div>
              </div>
              <input
                type="checkbox"
                checked={workspaceSidebarCollapsed}
                onChange={toggleWorkspaceSidebar}
                className="h-4 w-4 accent-[var(--padai-gold)]"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-4 px-3.5 py-3">
              <div>
                <div className="text-xs font-medium text-text-primary">Compact Chat Composer</div>
                <div className="text-[11px] text-text-muted">
                  Use single-row composer input for more timeline height
                </div>
              </div>
              <input
                type="checkbox"
                checked={composerCompact}
                onChange={(e) => setComposerCompact(e.target.checked)}
                className="h-4 w-4 accent-[var(--padai-gold)]"
              />
            </label>
          </div>
        </section>

        {/* Quick Catalog & Vault Setup */}
        <section>
          <div className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-text-muted">
            Quick Setup
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {[
              { label: 'BYOK Keys Vault', path: '/keys', icon: KeyRound },
              { label: 'Workspaces', path: '/workspace', icon: FolderKanban },
              { label: 'Squad Agents', path: '/agents', icon: Bot },
              { label: 'Engineering Skills', path: '/skills', icon: Sparkles },
              { label: 'Prompt Library', path: '/prompts', icon: MessageSquareText },
              { label: 'Documentation', path: '/docs', icon: BookOpen },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => jumpTo(item.path)}
                  className="flex min-h-[38px] items-center gap-2 rounded-lg border border-border-hairline bg-bg-surface px-3 py-2 text-xs font-medium text-text-secondary hover:border-gold/50 hover:text-text-primary"
                >
                  <Icon className="h-3.5 w-3.5 shrink-0 text-gold" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </Modal>
  );
};
