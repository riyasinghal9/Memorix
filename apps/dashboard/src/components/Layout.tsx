import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { clearToken } from "../api";
import { useEducatorWorkspace } from "../context/EducatorWorkspaceContext";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  Flame,
  BrainCircuit,
  TrendingUp,
  Timer,
  Award,
  Sparkles,
  Users,
  Activity,
  Layers,
  PenLine,
  ShieldCheck,
  LogOut,
  FolderTree,
  SquarePlus,
  ClipboardCheck,
  GraduationCap,
} from "lucide-react";

type NavItem = { path: string; label: string; Icon: LucideIcon; roles: string[] };

// roles: [] = everyone; non-empty = only those roles
const navItems: NavItem[] = [
  { path: "/",              label: "Overview",         Icon: LayoutDashboard, roles: ["CONTENT_LEAD", "ADMIN"] },
  { path: "/weakness",      label: "Weakness Heatmap", Icon: Flame,           roles: ["CONTENT_LEAD", "ADMIN"] },
  { path: "/forgettability",label: "Forgettability",   Icon: BrainCircuit,    roles: ["CONTENT_LEAD", "ADMIN"] },
  { path: "/retention",     label: "Retention Rates",  Icon: TrendingUp,      roles: ["CONTENT_LEAD", "ADMIN"] },
  { path: "/latency",       label: "Recall Latency",   Icon: Timer,           roles: ["CONTENT_LEAD", "ADMIN"] },
  { path: "/mastery",       label: "Mastery Progress", Icon: Award,           roles: ["CONTENT_LEAD", "ADMIN"] },
  { path: "/card-quality",  label: "Card Quality",     Icon: Sparkles,        roles: ["CONTENT_LEAD", "ADMIN"] },
  { path: "/cohort",        label: "Student Cohorts",  Icon: Users,           roles: ["CONTENT_LEAD", "ADMIN"] },
  { path: "/engagement",    label: "Engagement",       Icon: Activity,        roles: ["CONTENT_LEAD", "ADMIN"] },
];

const contentNavItems: NavItem[] = [
  { path: "/content/educators", label: "Educators",      Icon: GraduationCap,  roles: ["CONTENT_LEAD", "ADMIN"] },
  { path: "/content/create",    label: "Create Content", Icon: SquarePlus,     roles: ["CONTENT_LEAD", "ADMIN"] },
  { path: "/content/decks",     label: "Deck Pipeline",  Icon: Layers,         roles: ["CREATOR", "CONTENT_LEAD", "ADMIN"] },
  { path: "/content/queue",     label: "Review Queue",   Icon: ClipboardCheck, roles: ["EDUCATOR", "CONTENT_LEAD", "ADMIN"] },
  { path: "/content/creators",  label: "Creators",       Icon: PenLine,        roles: ["CONTENT_LEAD", "ADMIN"] },
  { path: "/content/taxonomy",  label: "Taxonomy",       Icon: FolderTree,     roles: ["CONTENT_LEAD", "ADMIN"] },
  { path: "/content/sop",       label: "Manage SOP",     Icon: ClipboardCheck, roles: ["CONTENT_LEAD", "ADMIN"] },
  { path: "/admin/users",       label: "Team & Permissions", Icon: ShieldCheck, roles: ["ADMIN"] },
];

const ROLE_LABELS: Record<string, { label: string; color: string }> = {
  ADMIN:        { label: "Admin",        color: "#E8646A" },
  CONTENT_LEAD: { label: "Content Lead", color: "#6C63FF" },
  CREATOR:      { label: "Creator",      color: "#00B894" },
  EDUCATOR:     { label: "Educator",     color: "#0D9488" },
};

function canSee(item: NavItem, role: string) {
  return item.roles.length === 0 || item.roles.includes(role);
}

export function Layout({
  children,
  onLogout,
  userRole,
}: {
  children: ReactNode;
  onLogout: () => void;
  userRole: string;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    educators,
    activeStream,
    activeTrack,
    activeSsSubject,
  } = useEducatorWorkspace();

  const showWorkspaceSwitcher = location.pathname.startsWith("/content") || location.pathname.startsWith("/admin");

  const handleLogout = () => {
    clearToken();
    onLogout();
  };

  const visibleNavItems     = navItems.filter((item) => canSee(item, userRole));
  const visibleContentItems = contentNavItems.filter((item) => canSee(item, userRole));
  const roleMeta            = ROLE_LABELS[userRole];

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <div className="sidebar-logo">Memorix</div>
        <div className="sidebar-subtitle">Dashboard</div>

        {/* Role badge */}
        {roleMeta && (
          <div style={{
            margin: "8px 12px 4px",
            padding: "4px 10px",
            borderRadius: 20,
            backgroundColor: `${roleMeta.color}22`,
            border: `1px solid ${roleMeta.color}44`,
            display: "inline-block",
            fontSize: 11,
            fontWeight: 700,
            color: roleMeta.color,
            letterSpacing: "0.5px",
          }}>
            {roleMeta.label}
          </div>
        )}

        {visibleNavItems.length > 0 && (
          <>
            <div style={{ fontSize: 10, fontWeight: 700, color: "rgba(255,255,255,0.35)", textTransform: "uppercase", letterSpacing: "1px", padding: "16px 12px 8px" }}>
              Analytics
            </div>
            <nav className="sidebar-nav">
              {visibleNavItems.map(({ path, label, Icon }) => (
                <NavLink
                  key={path}
                  to={path}
                  className={`sidebar-link ${location.pathname === path ? "active" : ""}`}
                >
                  <Icon size={16} strokeWidth={1.75} style={{ flexShrink: 0 }} />
                  {label}
                </NavLink>
              ))}
            </nav>
          </>
        )}

        {visibleContentItems.length > 0 && (
          <div style={{ borderTop: visibleNavItems.length > 0 ? "1px solid rgba(255,255,255,0.08)" : "none", marginTop: visibleNavItems.length > 0 ? 16 : 8, paddingTop: 16 }}>
            <div style={{ fontSize: 10, fontWeight: 700, color: "rgba(255,255,255,0.35)", textTransform: "uppercase", letterSpacing: "1px", padding: "0 12px 8px" }}>
              Content Ops
            </div>
            <nav className="sidebar-nav">
              {visibleContentItems.map(({ path, label, Icon }) => (
                <NavLink
                  key={path}
                  to={path}
                  onClick={(event) => {
                    if (location.pathname === path) {
                      event.preventDefault();
                      navigate(path, { replace: true, state: { resetAt: Date.now() } });
                    }
                  }}
                  className={`sidebar-link ${location.pathname.startsWith(path) ? "active" : ""}`}
                >
                  <Icon size={16} strokeWidth={1.75} style={{ flexShrink: 0 }} />
                  {label}
                </NavLink>
              ))}
            </nav>
          </div>
        )}

        <div style={{ marginTop: "auto", paddingTop: 32 }}>
          <button
            onClick={handleLogout}
            className="sidebar-link"
            style={{ width: "100%", border: "none", background: "none", textAlign: "left" }}
          >
            <LogOut size={16} strokeWidth={1.75} style={{ flexShrink: 0 }} />
            Logout
          </button>
        </div>
      </aside>

      <main className="main-content">
        {showWorkspaceSwitcher && (
          <div
            data-testid="educator-workspace-bar"
            style={{
              float: "right",
              marginLeft: 16,
              marginTop: 6,
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "6px 12px",
              borderRadius: 999,
              border: "1px solid var(--border)",
              background: "var(--bg-card, var(--surface))",
              fontSize: 12.5,
              boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
            }}
          >
            <GraduationCap size={14} color="var(--accent)" aria-hidden="true" />
            <strong style={{ color: "var(--text)" }}>
              {activeStream}
              {activeStream === "SS" && activeSsSubject ? ` · ${activeSsSubject}` : ""}
              {activeTrack ? ` · ${activeTrack.name}${activeTrack.brandName ? ` (${activeTrack.brandName})` : ""}` : " · General PG"}
            </strong>
          </div>
        )}
        {children}
      </main>
    </div>
  );
}
