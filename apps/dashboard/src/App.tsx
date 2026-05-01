import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { useState, useEffect, type ReactNode } from "react";
import { getToken, getRole, setRole, fetchMe } from "./api";
import { Layout } from "./components/Layout";
import { LoginPage } from "./pages/LoginPage";
import { OverviewPage } from "./pages/OverviewPage";
import { WeaknessHeatmapPage } from "./pages/WeaknessHeatmapPage";
import { ForgettabilityPage } from "./pages/ForgettabilityPage";
import { RetentionPage } from "./pages/RetentionPage";
import { LatencyPage } from "./pages/LatencyPage";
import { MasteryPage } from "./pages/MasteryPage";
import { CardQualityPage } from "./pages/CardQualityPage";
import { CohortPage } from "./pages/CohortPage";
import { EngagementPage } from "./pages/EngagementPage";
import { ContentDecksPage } from "./pages/ContentDecksPage";
import { ReviewQueuePage } from "./pages/ReviewQueuePage";
import { CreatorsPage } from "./pages/CreatorsPage";
import { AdminUsersPage } from "./pages/AdminUsersPage";
import { TaxonomyPage } from "./pages/TaxonomyPage";
import { ContentStatsPage } from "./pages/ContentStatsPage";

// Allowed roles per route
const ANALYTICS_ROLES = ["CONTENT_LEAD", "ADMIN"];
const CONTENT_ROLES   = ["CREATOR", "CONTENT_LEAD", "ADMIN"];
const REVIEWER_ROLES  = ["CONTENT_LEAD", "ADMIN"];
const ADMIN_ROLES     = ["ADMIN"];

export function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(!!getToken());
  const [userRole, setUserRole]     = useState<string>(getRole());

  // On mount: if already logged in, refresh role from the server in case it changed
  useEffect(() => {
    if (isLoggedIn) {
      fetchMe()
        .then((me) => { setRole(me.role); setUserRole(me.role); })
        .catch(() => {});
    }
  }, [isLoggedIn]);

  const handleLogin = () => {
    setIsLoggedIn(true);
    setUserRole(getRole()); // role was stored in localStorage by login()
  };

  const handleLogout = () => {
    setIsLoggedIn(false);
    setUserRole("STUDENT");
  };

  // Route guard: redirects to "/" if current role is not in the allowed list
  function RequireRole({ allowed, children }: { allowed: string[]; children: ReactNode }) {
    if (!allowed.includes(userRole)) return <Navigate to="/" replace />;
    return <>{children}</>;
  }

  if (!isLoggedIn) {
    return (
      <BrowserRouter>
        <LoginPage onLogin={handleLogin} />
      </BrowserRouter>
    );
  }

  return (
    <BrowserRouter>
      <Layout onLogout={handleLogout} userRole={userRole}>
        <Routes>
          {/* Analytics — CONTENT_LEAD and ADMIN only */}
          <Route path="/" element={
            userRole === "CREATOR"
              ? <Navigate to="/content/decks" replace />
              : <RequireRole allowed={ANALYTICS_ROLES}><OverviewPage /></RequireRole>
          } />
          <Route path="/weakness"       element={<RequireRole allowed={ANALYTICS_ROLES}><WeaknessHeatmapPage /></RequireRole>} />
          <Route path="/forgettability" element={<RequireRole allowed={ANALYTICS_ROLES}><ForgettabilityPage /></RequireRole>} />
          <Route path="/retention"      element={<RequireRole allowed={ANALYTICS_ROLES}><RetentionPage /></RequireRole>} />
          <Route path="/latency"        element={<RequireRole allowed={ANALYTICS_ROLES}><LatencyPage /></RequireRole>} />
          <Route path="/mastery"        element={<RequireRole allowed={ANALYTICS_ROLES}><MasteryPage /></RequireRole>} />
          <Route path="/card-quality"   element={<RequireRole allowed={ANALYTICS_ROLES}><CardQualityPage /></RequireRole>} />
          <Route path="/cohort"         element={<RequireRole allowed={ANALYTICS_ROLES}><CohortPage /></RequireRole>} />
          <Route path="/engagement"     element={<RequireRole allowed={ANALYTICS_ROLES}><EngagementPage /></RequireRole>} />

          {/* Content Ops — CREATOR and above */}
          <Route path="/content/decks" element={
            <RequireRole allowed={CONTENT_ROLES}><ContentDecksPage /></RequireRole>
          } />

          {/* Review Queue + Creators — CONTENT_LEAD and above */}
          <Route path="/content/queue" element={
            <RequireRole allowed={REVIEWER_ROLES}><ReviewQueuePage /></RequireRole>
          } />
          <Route path="/content/creators" element={
            <RequireRole allowed={REVIEWER_ROLES}><CreatorsPage /></RequireRole>
          } />
          <Route path="/content/taxonomy" element={
            <RequireRole allowed={REVIEWER_ROLES}><TaxonomyPage /></RequireRole>
          } />
          <Route path="/content/stats" element={
            <RequireRole allowed={CONTENT_ROLES}><ContentStatsPage /></RequireRole>
          } />

          {/* Users & Roles — ADMIN only */}
          <Route path="/admin/users" element={
            <RequireRole allowed={ADMIN_ROLES}><AdminUsersPage /></RequireRole>
          } />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}
