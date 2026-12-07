import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { useState, useEffect, type ReactNode } from "react";
import { getToken, getRole, setRole, fetchMe } from "./api";
import { Layout } from "./components/Layout";
import { EducatorWorkspaceProvider } from "./context/EducatorWorkspaceContext";
import { EducatorsPage } from "./pages/EducatorsPage";
import { ReviewQueuePage } from "./pages/ReviewQueuePage";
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
import { CreatorsPage } from "./pages/CreatorsPage";
import { TaxonomyPage } from "./pages/TaxonomyPage";
import { TeamPermissionsPage } from "./pages/TeamPermissionsPage";
import { CreateContentPage } from "./pages/CreateContentPage";
import { SopManagementPage } from "./pages/SopManagementPage";
import { EmployeeOnboardingPage } from "./pages/EmployeeOnboardingPage";
import { SetPasswordPage } from "./pages/SetPasswordPage";
import { EmployeeProfilePage } from "./pages/EmployeeProfilePage";

// Allowed roles per route
const ANALYTICS_ROLES = ["CONTENT_LEAD", "ADMIN"];
const CONTENT_ROLES   = ["CREATOR", "CONTENT_LEAD", "ADMIN"];
const REVIEWER_ROLES  = ["CONTENT_LEAD", "ADMIN"];
const EDUCATOR_QUEUE_ROLES = ["EDUCATOR", "CONTENT_LEAD", "ADMIN"];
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

  const resetMatch = window.location.pathname.match(/^\/reset-password$/);
  if (resetMatch) {
    const token = new URLSearchParams(window.location.search).get("token") || "";
    return <BrowserRouter><SetPasswordPage token={token} /></BrowserRouter>;
  }

  const onboardingMatch = window.location.pathname.match(/^\/onboarding\/([^/]+)$/);
  if (onboardingMatch) {
    return <BrowserRouter><EmployeeOnboardingPage token={onboardingMatch[1]} /></BrowserRouter>;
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
      <EducatorWorkspaceProvider isLoggedIn={isLoggedIn}>
      <Layout onLogout={handleLogout} userRole={userRole}>
        <Routes>
          {/* Analytics — CONTENT_LEAD and ADMIN only */}
          <Route path="/" element={
            userRole === "CREATOR"
              ? <Navigate to="/content/decks" replace />
              : userRole === "EDUCATOR"
                ? <Navigate to="/content/queue" replace />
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
          <Route path="/content/educators" element={
            <RequireRole allowed={REVIEWER_ROLES}><EducatorsPage /></RequireRole>
          } />
          <Route path="/content/decks" element={
            <RequireRole allowed={CONTENT_ROLES}><ContentDecksPage /></RequireRole>
          } />
          <Route path="/content/queue" element={
            <RequireRole allowed={EDUCATOR_QUEUE_ROLES}><ReviewQueuePage /></RequireRole>
          } />
          <Route path="/content/create" element={
            <RequireRole allowed={["CONTENT_LEAD", "ADMIN"]}><CreateContentPage /></RequireRole>
          } />
          <Route path="/content/sop" element={
            <RequireRole allowed={REVIEWER_ROLES}><SopManagementPage /></RequireRole>
          } />

          {/* Review Queue + Creators — CONTENT_LEAD and above */}
          <Route path="/content/creators" element={
            <RequireRole allowed={REVIEWER_ROLES}><CreatorsPage /></RequireRole>
          } />
          <Route path="/content/taxonomy" element={
            <RequireRole allowed={REVIEWER_ROLES}><TaxonomyPage /></RequireRole>
          } />
          <Route path="/content/stats" element={<Navigate to="/content/decks" replace />} />

          {/* Team role and permission management */}
          <Route path="/admin/users" element={
            <RequireRole allowed={ADMIN_ROLES}><TeamPermissionsPage /></RequireRole>
          } />
          <Route path="/admin/team/:id" element={
            <RequireRole allowed={ADMIN_ROLES}><EmployeeProfilePage /></RequireRole>
          } />
          <Route path="/admin/permissions" element={
            <RequireRole allowed={ADMIN_ROLES}><TeamPermissionsPage /></RequireRole>
          } />

          {/* Employee Profile - All authenticated users */}
          <Route path="/profile" element={
            isLoggedIn
              ? <EmployeeProfilePage />
              : <Navigate to="/" replace />
          } />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
      </EducatorWorkspaceProvider>
    </BrowserRouter>
  );
}
