/**
 * Root router, TanStack Query provider, and hybrid public/authenticated routing for URLNest.
 * `/` immediately presents the operational dashboard (live API when signed in, clearly-labeled
 * interactive preview when signed out), while `/docs/*` renders the documentation & diagram portal.
 */

import { lazy, Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/AppShell.js";
import { useAuthSession } from "./hooks/use-auth.js";
import { ThemeProvider } from "./hooks/use-theme.js";
import { LinkDetailPage } from "./pages/LinkDetailPage.js";
import { LinksPage } from "./pages/LinksPage.js";
import { LoginPage } from "./pages/LoginPage.js";
import { OverviewPage } from "./pages/OverviewPage.js";
import { SettingsPage } from "./pages/SettingsPage.js";
import { SetupPage } from "./pages/SetupPage.js";

const DocsPage = lazy(() =>
  import("./pages/DocsPage.js").then((module) => ({ default: module.DocsPage })),
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

/** Renders the shared masthead shell across dashboard, link management, settings, and docs. */
function WorkspaceRoutes() {
  const session = useAuthSession();
  const userEmail = session.data?.user.email ?? null;

  return (
    <AppShell userEmail={userEmail}>
      {({ openCreateDrawer }) => (
        <Routes>
          <Route path="/" element={<OverviewPage onOpenCreate={openCreateDrawer} />} />
          <Route path="/app" element={<OverviewPage onOpenCreate={openCreateDrawer} />} />
          <Route path="/app/links" element={<LinksPage onOpenCreate={openCreateDrawer} />} />
          <Route path="/app/links/:id" element={<LinkDetailPage />} />
          <Route path="/app/settings" element={<SettingsPage />} />
          <Route
            path="/docs"
            element={
              <Suspense
                fallback={
                  <div style={{ display: "grid", gap: 16 }}>
                    <div className="skeleton" style={{ height: 42, width: 320 }} />
                    <div className="skeleton" style={{ height: 340, width: "100%" }} />
                  </div>
                }
              >
                <DocsPage />
              </Suspense>
            }
          />
          <Route
            path="/docs/:sectionId"
            element={
              <Suspense
                fallback={
                  <div style={{ display: "grid", gap: 16 }}>
                    <div className="skeleton" style={{ height: 42, width: 320 }} />
                    <div className="skeleton" style={{ height: 340, width: "100%" }} />
                  </div>
                }
              >
                <DocsPage />
              </Suspense>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      )}
    </AppShell>
  );
}

/** Top-level URLNest React application. */
export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/setup" element={<SetupPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/*" element={<WorkspaceRoutes />} />
          </Routes>
        </BrowserRouter>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
