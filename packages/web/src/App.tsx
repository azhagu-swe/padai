import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/AppShell';
import { ToastProvider } from '@/components/ui/Toast';
import { AgentsPage } from '@/pages/AgentsPage';
import { ByokPage } from '@/pages/ByokPage';
import { DocsPage } from '@/pages/DocsPage';
import { PromptsPage } from '@/pages/PromptsPage';
import { SkillsPage } from '@/pages/SkillsPage';
import { WorkspaceCommandCenter } from '@/pages/WorkspaceCommandCenter';
import { WorkspaceInitPage } from '@/pages/WorkspaceInitPage';
import { WorkspaceSetupPage } from '@/pages/WorkspaceSetupPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export const App: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <BrowserRouter>
          <AppShell>
          <Routes>
            <Route path="/" element={<Navigate to="/workspace" replace />} />
            <Route path="/workspace" element={<WorkspaceInitPage />} />
            <Route path="/workspace/:id/setup" element={<WorkspaceSetupPage />} />
            <Route path="/workspace/:id/byok" element={<ByokPage />} />
            <Route path="/workspace/:id" element={<WorkspaceCommandCenter />} />
            <Route path="/agents" element={<AgentsPage />} />
            <Route path="/skills" element={<SkillsPage />} />
            <Route path="/prompts" element={<PromptsPage />} />
            <Route path="/keys" element={<ByokPage />} />
            <Route path="/docs" element={<DocsPage />} />
            <Route path="/docs/:lang/:slug" element={<DocsPage />} />
            <Route path="*" element={<Navigate to="/workspace" replace />} />
          </Routes>
          </AppShell>
        </BrowserRouter>
      </ToastProvider>
    </QueryClientProvider>
  );
};
