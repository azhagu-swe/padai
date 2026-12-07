import { describe, expect, it } from 'vitest';
import { THEME_ORDER, useAppStore } from '../store/useAppStore';

describe('@padai/web store & state', () => {
  it('cycles through all 4 themes (dark, light, abyss, paper)', () => {
    expect(THEME_ORDER).toEqual(['dark', 'light', 'abyss', 'paper']);

    useAppStore.getState().setTheme('dark');
    expect(useAppStore.getState().theme).toBe('dark');

    useAppStore.getState().toggleTheme();
    expect(useAppStore.getState().theme).toBe('light');

    useAppStore.getState().toggleTheme();
    expect(useAppStore.getState().theme).toBe('abyss');

    useAppStore.getState().toggleTheme();
    expect(useAppStore.getState().theme).toBe('paper');

    useAppStore.getState().toggleTheme();
    expect(useAppStore.getState().theme).toBe('dark');
  });

  it('toggles outer & workspace sidebars, settings modal, and agentStatuses', () => {
    const prevOuter = useAppStore.getState().sidebarCollapsed;
    useAppStore.getState().toggleSidebar();
    expect(useAppStore.getState().sidebarCollapsed).toBe(!prevOuter);

    const prevWs = useAppStore.getState().workspaceSidebarCollapsed;
    useAppStore.getState().toggleWorkspaceSidebar();
    expect(useAppStore.getState().workspaceSidebarCollapsed).toBe(!prevWs);

    useAppStore.getState().setSettingsOpen(true);
    expect(useAppStore.getState().settingsOpen).toBe(true);
    useAppStore.getState().setSettingsOpen(false);
    expect(useAppStore.getState().settingsOpen).toBe(false);

    useAppStore.getState().setAgentStatus('agent-1', 'coding');
    expect(useAppStore.getState().agentStatuses['agent-1']).toBe('coding');
    useAppStore.getState().setAgentStatus('agent-1', 'idle');
    expect(useAppStore.getState().agentStatuses['agent-1']).toBe('idle');
  });
});
