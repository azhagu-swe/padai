import React, { Suspense, lazy } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/AppShell';
import { ToastProvider } from '@/components/ui/Toast';

const AgentsPage = lazy(() =>
  import('@/pages/AgentsPage').then((m) => ({ default: m.AgentsPage })),
);
const ByokPage = lazy(() =>
  import('@/pages/ByokPage').then((m) => ({ default: m.ByokPage })),
);
const DocsPage = lazy(() =>
  import('@/pages/DocsPage').then((m) => ({ default: m.DocsPage })),
);
const PromptsPage = lazy(() =>
  import('@/pages/PromptsPage').then((m) => ({ default: m.PromptsPage })),
);
const SkillsPage = lazy(() =>
  import('@/pages/SkillsPage').then((m) => ({ default: m.SkillsPage })),
);
const WorkspaceCommandCenter = lazy(() =>
  import('@/pages/WorkspaceCommandCenter').then((m) => ({ default: m.WorkspaceCommandCenter })),
);
const WorkspaceInitPage = lazy(() =>
  import('@/pages/WorkspaceInitPage').then((m) => ({ default: m.WorkspaceInitPage })),
);
const WorkspaceSetupPage = lazy(() =>
  import('@/pages/WorkspaceSetupPage').then((m) => ({ default: m.WorkspaceSetupPage })),
);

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
            <Suspense fallback={null}>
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
            </Suspense>
          </AppShell>
        </BrowserRouter>
      </ToastProvider>
    </QueryClientProvider>
  );
};
