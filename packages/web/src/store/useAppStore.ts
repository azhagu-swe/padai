import { create } from 'zustand';
import { applyDocumentLanguage, getInitialLanguage } from '@/i18n/core';
import type { SupportedLocale } from '@/i18n/types';

export type ThemeMode = 'dark' | 'light' | 'abyss' | 'paper';

export const THEME_ORDER: ThemeMode[] = ['dark', 'light', 'abyss', 'paper'];

interface AppState {
  language: SupportedLocale;
  setLanguage: (lang: SupportedLocale) => void;
  toggleLanguage: () => void;
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;
  workspaceSidebarCollapsed: boolean;
  toggleWorkspaceSidebar: () => void;
  setWorkspaceSidebarCollapsed: (collapsed: boolean) => void;
  composerCompact: boolean;
  setComposerCompact: (compact: boolean) => void;
  settingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
  quickSwitcherOpen: boolean;
  setQuickSwitcherOpen: (open: boolean) => void;
  agentStatuses: Record<string, 'idle' | 'thinking' | 'coding'>;
  setAgentStatus: (agentId: string, status: 'idle' | 'thinking' | 'coding') => void;
}

function getInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem('padai-theme');
    if (saved === 'light' || saved === 'dark' || saved === 'abyss' || saved === 'paper') {
      return saved;
    }
  } catch {
    // ignore
  }
  return 'dark';
}

function applyThemeClass(theme: ThemeMode) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-theme', theme);
  if (theme === 'dark' || theme === 'abyss') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  try {
    localStorage.setItem('padai-theme', theme);
  } catch {
    // ignore
  }
}

function getStoredBool(key: string, fallback = false): boolean {
  try {
    const val = localStorage.getItem(key);
    return val === null ? fallback : val === 'true';
  } catch {
    return fallback;
  }
}

function setStoredBool(key: string, value: boolean) {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // ignore
  }
}

const initialTheme = getInitialTheme();
applyThemeClass(initialTheme);
const initialLanguage = getInitialLanguage();
applyDocumentLanguage(initialLanguage);

export const useAppStore = create<AppState>((set) => ({
  language: initialLanguage,
  setLanguage: (language) => {
    applyDocumentLanguage(language);
    set({ language });
  },
  toggleLanguage: () =>
    set((state) => {
      const next: SupportedLocale = state.language === 'en' ? 'ta' : 'en';
      applyDocumentLanguage(next);
      return { language: next };
    }),
  theme: initialTheme,
  setTheme: (theme) => {
    applyThemeClass(theme);
    set({ theme });
  },
  toggleTheme: () =>
    set((state) => {
      const idx = THEME_ORDER.indexOf(state.theme);
      const next = THEME_ORDER[(idx + 1) % THEME_ORDER.length];
      applyThemeClass(next);
      return { theme: next };
    }),
  sidebarCollapsed: getStoredBool('padai-sidebar-collapsed', false),
  toggleSidebar: () =>
    set((state) => {
      const next = !state.sidebarCollapsed;
      setStoredBool('padai-sidebar-collapsed', next);
      return { sidebarCollapsed: next };
    }),
  workspaceSidebarCollapsed: getStoredBool('padai-ws-sidebar-collapsed', false),
  toggleWorkspaceSidebar: () =>
    set((state) => {
      const next = !state.workspaceSidebarCollapsed;
      setStoredBool('padai-ws-sidebar-collapsed', next);
      return { workspaceSidebarCollapsed: next };
    }),
  setWorkspaceSidebarCollapsed: (collapsed) => {
    setStoredBool('padai-ws-sidebar-collapsed', collapsed);
    set({ workspaceSidebarCollapsed: collapsed });
  },
  composerCompact: getStoredBool('padai-composer-compact', false),
  setComposerCompact: (compact) => {
    setStoredBool('padai-composer-compact', compact);
    set({ composerCompact: compact });
  },
  settingsOpen: false,
  setSettingsOpen: (open) => set({ settingsOpen: open }),
  quickSwitcherOpen: false,
  setQuickSwitcherOpen: (open) => set({ quickSwitcherOpen: open }),
  agentStatuses: {},
  setAgentStatus: (agentId, status) =>
    set((state) => ({
      agentStatuses: { ...state.agentStatuses, [agentId]: status },
    })),
}));
