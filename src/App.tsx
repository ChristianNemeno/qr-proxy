import { useEffect, useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { api, type AppConfig, type User } from "./lib/api";
import { AnalyticsPage } from "./pages/AnalyticsPage";
import { AuthPage } from "./pages/AuthPage";
import { DashboardPage } from "./pages/DashboardPage";
import { LinkEditorPage } from "./pages/LinkEditorPage";

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [config, setConfig] = useState<AppConfig>({
    baseUrl: window.location.origin,
    allowSignup: true,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      api.getConfig().catch(() => ({
        baseUrl: window.location.origin,
        allowSignup: true,
      })),
      api
        .me()
        .then((r) => r.user)
        .catch(() => null),
    ]).then(([cfg, currentUser]) => {
      if (cancelled) return;
      setConfig(cfg);
      setUser(currentUser);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleLogout = async () => {
    try {
      await api.logout();
    } finally {
      setUser(null);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
        Loading...
      </div>
    );
  }

  if (!user) {
    return (
      <AuthPage
        allowSignup={config.allowSignup}
        onAuthenticated={(u) => setUser(u)}
      />
    );
  }

  return (
    <Layout user={user} onLogout={handleLogout}>
      <Routes>
        <Route path="/" element={<DashboardPage baseUrl={config.baseUrl} />} />
        <Route path="/links/new" element={<LinkEditorPage baseUrl={config.baseUrl} />} />
        <Route path="/links/:id" element={<LinkEditorPage baseUrl={config.baseUrl} />} />
        <Route
          path="/links/:id/analytics"
          element={<AnalyticsPage baseUrl={config.baseUrl} />}
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}
