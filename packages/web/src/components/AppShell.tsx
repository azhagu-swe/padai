import React, { Suspense, lazy, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  BookOpen,
  Bot,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Command,
  FolderKanban,
  KeyRound,
  Languages,
  MessageSquareText,
  Moon,
  ScrollText,
  Search,
  Settings,
  Sparkles,
  Sun,
  Waves,
} from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from '@/i18n/useTranslation';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useAppStore, type ThemeMode } from '@/store/useAppStore';
import { BrandLogo } from './BrandLogo';

const QuickSwitcherModal = lazy(() =>
  import('./QuickSwitcherModal').then((m) => ({ default: m.QuickSwitcherModal })),
);
const SettingsModal = lazy(() =>
  import('./SettingsModal').then((m) => ({ default: m.SettingsModal })),
);

const THEME_META: Record<ThemeMode, { labelKey: string; Icon: React.FC<{ className?: string }> }> = {
  dark: { labelKey: 'settings.themeDarkName', Icon: Moon },
  light: { labelKey: 'settings.themeLightName', Icon: Sun },
  abyss: { labelKey: 'settings.themeAbyssName', Icon: Waves },
  paper: { labelKey: 'settings.themePaperName', Icon: ScrollText },
};

interface AppShellProps {
  children: React.ReactNode;
}

const DESKTOP_NAV_ITEMS = [
  { labelKey: 'navigation.workspace', to: '/workspace', icon: FolderKanban, match: '/workspace' },
  { labelKey: 'navigation.agents', to: '/agents', icon: Bot, match: '/agents' },
  { labelKey: 'navigation.skills', to: '/skills', icon: Sparkles, match: '/skills' },
  { labelKey: 'navigation.prompts', to: '/prompts', icon: MessageSquareText, match: '/prompts' },
  { labelKey: 'navigation.docs', to: '/docs', icon: BookOpen, match: '/docs' },
  { labelKey: 'navigation.byokVault', to: '/keys', icon: KeyRound, match: '/keys' },
];

const MOBILE_NAV_TABS = [
  { labelKey: 'navigation.workspace', to: '/workspace', icon: FolderKanban },
  { labelKey: 'navigation.agents', to: '/agents', icon: Bot },
  { labelKey: 'navigation.skills', to: '/skills', icon: Sparkles },
  { labelKey: 'navigation.prompts', to: '/prompts', icon: MessageSquareText },
  { labelKey: 'navigation.keysShort', to: '/keys', icon: KeyRound },
  { labelKey: 'navigation.docs', to: '/docs', icon: BookOpen },
];

export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { t, language, toggleLanguage } = useTranslation();
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const sidebarCollapsed = useAppStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useAppStore((s) => s.toggleSidebar);
  const quickSwitcherOpen = useAppStore((s) => s.quickSwitcherOpen);
  const setQuickSwitcherOpen = useAppStore((s) => s.setQuickSwitcherOpen);
  const settingsOpen = useAppStore((s) => s.settingsOpen);
  const setSettingsOpen = useAppStore((s) => s.setSettingsOpen);
  const [wsDropdownOpen, setWsDropdownOpen] = useState(false);

  const { data: byokData } = useQuery({
    queryKey: ['byok'],
    queryFn: api.listByok,
    staleTime: 15_000,
  });

  const { data: workspacesData } = useQuery({
    queryKey: ['workspaces'],
    queryFn: api.listWorkspaces,
    staleTime: 15_000,
  });

  const activePath = location.pathname.replace(/^\/ta(?=\/|$)/, '') || '/';
  const keysReady = Boolean(byokData?.anyReady);
  const recentWorkspaces = workspacesData?.workspaces || [];
  const routeWsMatch = activePath.match(/^\/workspace\/([^/]+)/);
  const activeWs =
    (routeWsMatch && recentWorkspaces.find((w) => w.id === routeWsMatch[1])) ||
    recentWorkspaces[0];

  const ThemeIcon = THEME_META[theme].Icon;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuickSwitcherOpen(true);
      } else if ((e.metaKey || e.ctrlKey) && e.key === ',') {
        e.preventDefault();
        setSettingsOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setQuickSwitcherOpen, setSettingsOpen]);

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-bg-canvas text-text-primary pb-[calc(3.25rem+env(safe-area-inset-bottom))] sm:gap-3 sm:p-3 sm:pb-3">
      {/* Locked Collapsible Left Sidebar Card (>= 640px) */}
      <aside
        className={cn(
          'relative hidden sm:flex h-full shrink-0 flex-col justify-between overflow-hidden rounded-2xl border border-border-hairline bg-bg-surface shadow-sm transition-[width] duration-200 ease-out',
          sidebarCollapsed ? 'w-[70px]' : 'w-[248px]',
        )}
      >
        {/* Docked Half-Pill Collapse / Expand Tab */}
        <button
          type="button"
          onClick={toggleSidebar}
          aria-label={sidebarCollapsed ? t('navigation.expandSidebar') : t('navigation.collapseSidebar')}
          title={sidebarCollapsed ? t('navigation.expandSidebar') : t('navigation.collapseSidebar')}
          className="absolute right-0 top-6 z-50 hidden sm:flex h-8 w-5 md:h-8 md:w-5 items-center justify-center rounded-l-full rounded-r-none border border-r-0 border-border-hairline bg-bg-elevated shadow-md hover:bg-bg-interactive text-gold hover:text-gold after:content-[''] after:absolute after:-inset-2 after:rounded-l-full"
        >
          {sidebarCollapsed ? (
            <ChevronRight className="h-3.5 w-3.5 translate-x-0.5" aria-hidden="true" />
          ) : (
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>

        {/* Scroll-safe top + middle section inside fixed sidebar */}
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Top Brand + Workspace Dropdown */}
          <div className="shrink-0 border-b border-border-hairline p-2.5 flex flex-col gap-2">
            <Link
              to="/workspace"
              className={cn(
                'flex items-center py-1',
                sidebarCollapsed ? 'justify-center' : 'px-1.5 pr-6',
              )}
            >
              <BrandLogo compact={sidebarCollapsed} />
            </Link>

            {!sidebarCollapsed && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setWsDropdownOpen((v) => !v)}
                  className="flex w-full items-center justify-between rounded-lg border border-border-hairline bg-bg-elevated px-2.5 py-2 text-left hover:border-gold/50 transition-colors"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-gold-soft border border-gold/40 text-gold">
                      <FolderKanban className="h-3 w-3" />
                    </span>
                    <span className="truncate text-xs font-medium leading-relaxed text-text-primary">
                      {activeWs ? activeWs.name : t('navigation.selectWorkspace')}
                    </span>
                  </div>
                  <ChevronDown className="h-3.5 w-3.5 shrink-0 text-text-muted" />
                </button>

                {wsDropdownOpen && (
                  <div className="absolute left-0 right-0 top-full z-30 mt-1 overflow-hidden rounded-lg border border-border-hairline bg-bg-surface shadow-xl">
                    {recentWorkspaces.slice(0, 5).map((ws) => (
                      <button
                        key={ws.id}
                        type="button"
                        onClick={() => {
                          setWsDropdownOpen(false);
                          navigate(`/workspace/${ws.id}`);
                        }}
                        className="flex w-full items-center justify-between px-3 py-2 text-left text-xs text-text-secondary hover:bg-bg-interactive hover:text-text-primary"
                      >
                        <span className="truncate">{ws.name}</span>
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-accent shrink-0" />
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        setWsDropdownOpen(false);
                        navigate('/workspace');
                      }}
                      className="w-full border-t border-border-subtle px-3 py-2 text-left text-xs font-medium leading-relaxed text-gold hover:bg-bg-interactive"
                    >
                      {t('navigation.newOpenWorkspace')}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Primary Navigation */}
          <nav
            className={cn(
              'shrink-0 flex flex-col gap-1.5 border-b border-border-hairline',
              sidebarCollapsed ? 'items-center p-2.5' : 'p-3',
            )}
            aria-label="Primary Navigation"
          >
            {!sidebarCollapsed && (
              <span className="px-2 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                {t('navigation.navigateHeading')}
              </span>
            )}
            {DESKTOP_NAV_ITEMS.map(
              (item) => {
                const active = activePath.startsWith(item.match);
                const Icon = item.icon;
                const label = t(item.labelKey);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    title={label}
                    className={cn(
                      'flex items-center transition-colors',
                      sidebarCollapsed
                        ? 'h-11 w-11 justify-center rounded-xl'
                        : 'min-h-[42px] gap-3 rounded-xl px-3.5 py-1.5 text-[13px] font-medium leading-relaxed',
                      active
                        ? 'bg-gold text-on-gold font-semibold shadow-sm'
                        : 'text-text-secondary hover:bg-bg-interactive hover:text-text-primary',
                    )}
                  >
                    <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                    {!sidebarCollapsed && <span className="truncate">{label}</span>}
                  </Link>
                );
              },
            )}
          </nav>


        </div>

        {/* Bottom Theme Cycle + Settings Footer */}
        <div
          className={cn(
            'shrink-0 border-t border-border-hairline p-2.5 flex items-center gap-1.5',
            sidebarCollapsed ? 'flex-col justify-center' : 'justify-between px-3',
          )}
        >
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`${t('navigation.cycleTheme')} (${t(THEME_META[theme].labelKey)})`}
            title={`${t('navigation.themeLabel')}: ${t(THEME_META[theme].labelKey)}`}
            className={cn(
              'flex items-center justify-center rounded-xl border border-border-hairline bg-bg-elevated text-text-secondary hover:border-gold/50 hover:text-text-primary transition-colors',
              sidebarCollapsed ? 'h-10 w-10' : 'h-9 flex-1 px-3 gap-2 text-xs font-medium',
            )}
          >
            <ThemeIcon className="h-4 w-4 text-gold" />
            {!sidebarCollapsed && <span>{t(THEME_META[theme].labelKey)}</span>}
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label={t('navigation.openSettings')}
            title={`${t('navigation.openSettings')} (⌘,)`}
            className={cn(
              'flex items-center justify-center rounded-xl border border-border-hairline bg-bg-elevated text-text-secondary hover:border-gold/50 hover:text-gold transition-colors',
              sidebarCollapsed ? 'h-10 w-10' : 'h-9 w-9 shrink-0',
            )}
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </aside>

      {/* Right Main Card Panel (Pinned Header + Inner Scrolling Content) */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-bg-surface sm:rounded-2xl sm:border sm:border-border-hairline sm:shadow-sm">
        {/* Pinned Top Header */}
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-border-hairline bg-bg-surface/95 px-3 sm:px-5 backdrop-blur-md">
          <div className="flex items-center gap-2 sm:hidden">
            <Link to="/workspace">
              <BrandLogo />
            </Link>
          </div>

          <div className="hidden sm:flex items-center gap-2.5 min-w-0">
            <span className="font-[var(--font-display)] text-sm font-semibold text-text-primary truncate">
              {activeWs ? activeWs.name : 'PadAI Workspace'}
            </span>
            <span className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-border-hairline bg-bg-elevated px-2.5 py-0.5 font-mono text-[11px] text-text-muted tabular-nums">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              <span className="truncate max-w-[240px]">
                {activeWs ? activeWs.rootPath : '~/.padai/padai.db'}
              </span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            {/* Search / Quick Switcher Pill matching reference top-right */}
            <button
              type="button"
              onClick={() => setQuickSwitcherOpen(true)}
              className="flex min-h-[36px] items-center gap-2 rounded-lg border border-border-hairline bg-bg-elevated px-2.5 sm:px-3 text-xs text-text-secondary hover:border-gold/50 hover:text-text-primary transition-colors"
              title="Quick Switcher (Cmd/Ctrl + K)"
            >
              <Search className="h-3.5 w-3.5 text-text-muted hidden sm:inline" aria-hidden="true" />
              <Command className="h-3.5 w-3.5 sm:hidden" aria-hidden="true" />
              <span className="hidden sm:inline">{t('navigation.searchButton')}</span>
              <kbd className="hidden sm:inline rounded border border-border-hairline bg-bg-surface px-1.5 py-0.5 font-mono text-[10px] text-text-muted">
                ⌘K
              </kbd>
            </button>

            {/* Quick Bilingual EN / தமிழ் Switcher Pill */}
            <button
              type="button"
              onClick={toggleLanguage}
              aria-label={t('navigation.switchLanguageQuick')}
              title={t('navigation.switchLanguageQuick')}
              data-testid="header-lang-switcher"
              className="flex min-h-[36px] items-center gap-1.5 rounded-lg border border-border-hairline bg-bg-elevated px-2.5 text-xs font-semibold leading-relaxed text-text-primary hover:border-gold/50 hover:text-gold transition-colors"
            >
              <Languages className="h-3.5 w-3.5 text-gold shrink-0" aria-hidden="true" />
              <span>{language === 'ta' ? 'தமிழ்' : 'EN'}</span>
            </button>

            {/* BYOK Status Pill */}
            <button
              type="button"
              onClick={() => navigate('/keys')}
              className={cn(
                'flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 text-xs font-medium leading-relaxed transition-colors',
                keysReady
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-status-success hover:bg-emerald-500/20'
                  : 'border-gold/35 bg-gold-soft text-gold hover:bg-gold/20',
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'h-2 w-2 rounded-full',
                  keysReady ? 'bg-status-success' : 'bg-gold',
                )}
              />
              <span>{keysReady ? t('navigation.keysReady') : t('navigation.setupKey')}</span>
            </button>

            {/* Application Settings Gear */}
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label={t('navigation.openSettings')}
              title={`${t('navigation.openSettings')} (⌘,)`}
              data-testid="header-settings-btn"
              className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-border-hairline bg-bg-elevated text-text-secondary hover:border-gold/50 hover:text-gold transition-colors"
            >
              <Settings className="h-4 w-4" aria-hidden="true" />
            </button>

            {/* Mobile-only Theme Cycle */}
            <button
              type="button"
              onClick={toggleTheme}
              className="flex sm:hidden min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-border-hairline bg-bg-elevated text-text-secondary hover:bg-bg-interactive"
              aria-label={`${t('navigation.cycleTheme')} (${t(THEME_META[theme].labelKey)})`}
              title={`${t('navigation.themeLabel')}: ${t(THEME_META[theme].labelKey)}`}
            >
              <ThemeIcon className="h-3.5 w-3.5 text-gold" />
            </button>
          </div>
        </header>

        {/* Inner Scrollable Content Area (Sidebar & Header remain locked) */}
        <main className="flex-1 min-h-0 overflow-y-auto">{children}</main>
      </div>

      {/* Mobile Fixed Bottom Navigation (< 640px) */}
      <nav
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t border-border-hairline bg-bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md sm:hidden"
        aria-label="Mobile Navigation"
      >
        {MOBILE_NAV_TABS.map((tab) => {
          const active = activePath.startsWith(tab.to);
          const Icon = tab.icon;
          return (
            <Link
              key={tab.to}
              to={tab.to}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'relative flex min-h-[52px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors',
                active ? 'text-gold' : 'text-text-muted hover:text-text-primary',
              )}
            >
              {active && (
                <span aria-hidden="true" className="absolute top-0 h-0.5 w-8 rounded-full bg-gold" />
              )}
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{t(tab.labelKey)}</span>
            </Link>
          );
        })}
      </nav>

      {quickSwitcherOpen && (
        <Suspense fallback={null}>
          <QuickSwitcherModal />
        </Suspense>
      )}
      {settingsOpen && (
        <Suspense fallback={null}>
          <SettingsModal />
        </Suspense>
      )}
    </div>
  );
};
