import { ArrowLeft } from "lucide-react";
import { Fragment, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { api, fetchMe } from "../api";

const OPERATIONAL_ROLES = ["CREATOR", "CONTENT_LEAD", "EDUCATOR", "ADMIN"] as const;
type OperationalRole = typeof OPERATIONAL_ROLES[number];

const PERMISSIONS = [
  ["canCreateContent", "Create content and decks"],
  ["canCreateCards", "Create and edit cards"],
  ["canReview", "Review submitted decks"],
  ["canApprove", "Approve or reject content"],
  ["canPublish", "Publish approved decks"],
  ["canManageTaxonomy", "Manage subjects and taxonomy"],
  ["canManageTeam", "Manage team and permissions"],
] as const;

const DEPARTMENT_OPTIONS = [
  "Academic & Content",
  "Content Verification / Quality Control",
  "Product & Technology",
  "Operations",
  "Student Support",
  "Administration",
];

const DESIGNATION_OPTIONS = [
  "Super Admin",
  "Academic Admin",
  "Content Creator",
  "Internal Reviewer",
  "Educator Approver",
  "Operations Manager",
  "Student Support",
  "Viewer / Analyst",
];

type TeamMember = {
  id: string;
  email: string;
  displayName?: string;
  role: string;
  createdAt: string;
  permissions: Record<(typeof PERMISSIONS)[number][0], boolean>;
};

export function TeamPermissionsPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const resetAt = (location.state as { resetAt?: number } | null)?.resetAt;

  useEffect(() => {
    if (!resetAt) return;
    setSelectedOnboarding(null);
    setEditingOnboarding(null);
    setShowOnboarding(false);
  }, [resetAt]);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [onboarding, setOnboarding] = useState<any[]>([]);
  const [inviteName, setInviteName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("CONTENT_CREATOR");
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [inviteResult, setInviteResult] = useState<any>(null);
  const [selectedOnboarding, setSelectedOnboarding] = useState<any>(null);
  const [onboardingActionLoading, setOnboardingActionLoading] = useState(false);
  const [activationResult, setActivationResult] = useState<any>(null);
  const [editingOnboarding, setEditingOnboarding] = useState<any>(null);
  const [editForm, setEditForm] = useState<Record<string, string>>({});
  const [hrForm, setHrForm] = useState<Record<string, string>>({});

  async function load() {
    setLoading(true);
    try { setMembers(await api.adminTeam()); }
    catch (e: any) { setError(e.message); }
    finally { setLoading(false); }
  }

  useEffect(() => {
    load();
    api.adminOnboarding().then(setOnboarding).catch(() => setOnboarding([]));
  }, []);

  async function createInvite() {
    if (!inviteName.trim() || !inviteEmail.trim()) return;
    setCreatingInvite(true);
    setError("");
    try {
      const result = await api.createTeamOnboarding({
        fullName: inviteName.trim(),
        personalEmail: inviteEmail.trim(),
        role: inviteRole,
      });
      setInviteResult(result);
      setInviteName("");
      setInviteEmail("");
      setOnboarding(await api.adminOnboarding());
    } catch (e: any) {
      setError(e.message);
    } finally {
      setCreatingInvite(false);
    }
  }

  async function copyInvite(link: string) {
    try { await navigator.clipboard.writeText(link); }
    catch { window.prompt("Copy this onboarding link:", link); }
  }

  async function verifyOnboarding() {
    if (!selectedOnboarding) return;
    setOnboardingActionLoading(true);
    setError("");
    try {
      await api.verifyOnboarding(selectedOnboarding.id);
      setOnboarding(await api.adminOnboarding());
      setSelectedOnboarding((current: any) => current ? { ...current, status: "HR_VERIFIED" } : current);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setOnboardingActionLoading(false);
    }
  }

  async function activateOnboardingAccount() {
    if (!selectedOnboarding) return;
    setOnboardingActionLoading(true);
    setError("");
    try {
      const result = await api.activateOnboarding(selectedOnboarding.id);
      setActivationResult(result);
      setOnboarding(await api.adminOnboarding());
      setSelectedOnboarding((current: any) => current ? { ...current, status: "ACCOUNT_ACTIVATION_PENDING", memorixUserId: result.memorixUserId } : current);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setOnboardingActionLoading(false);
    }
  }

  async function saveHrContinuation() {
    if (!selectedOnboarding) return;
    setOnboardingActionLoading(true);
    setError("");
    try {
      const loginEmail = hrForm.loginEmail || `${selectedOnboarding.fullName.toLowerCase().replace(/[^a-z0-9]+/g,".").replace(/^\.|\.$/g,"")}@memorix.app`;
      await api.continueOnboarding(selectedOnboarding.id, { ...hrForm, loginEmail });
      setOnboarding(await api.adminOnboarding());
      setSelectedOnboarding((current: any) => current ? { ...current, status: "EMPLOYMENT_DETAILS_COMPLETE", loginEmail } : current);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setOnboardingActionLoading(false);
    }
  }

  async function returnOnboarding() {
    if (!selectedOnboarding) return;
    setOnboardingActionLoading(true);
    setError("");
    try {
      await api.returnOnboarding(selectedOnboarding.id);
      setOnboarding(await api.adminOnboarding());
      setSelectedOnboarding((current: any) => current ? { ...current, status: "RETURNED_FOR_CORRECTION" } : current);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setOnboardingActionLoading(false);
    }
  }

  async function changeRole(member: TeamMember, role: OperationalRole) {
    setSaving(member.id);
    setError("");
    try {
      await api.setUserRole(member.id, role);
      setMembers((items) => items.map((item) => item.id === member.id ? { ...item, role } : item));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(null);
    }
  }

  async function toggle(member: TeamMember, key: (typeof PERMISSIONS)[number][0]) {
    const permissions = { ...member.permissions, [key]: !member.permissions[key] };
    setMembers((items) => items.map((item) => item.id === member.id ? { ...item, permissions } : item));
    setSaving(member.id);
    setError("");
    try { await api.setTeamPermissions(member.id, permissions); }
    catch (e: any) { setError(e.message); await load(); }
    finally { setSaving(null); }
  }

  function openEdit(item: any) {
    setEditingOnboarding(item);
    setEditForm({
      fullName: item.fullName || "",
      personalEmail: item.personalEmail || "",
      phoneNumber: item.phoneNumber || "",
      dateOfBirth: item.dateOfBirth || "",
      currentAddress: item.currentAddress || "",
      permanentAddress: item.permanentAddress || "",
      emergencyContactName: item.emergencyContactName || "",
      emergencyContactPhone: item.emergencyContactPhone || "",
      department: item.department || "",
      designation: item.designation || "",
      joiningDate: item.joiningDate || "",
      employmentType: item.employmentType || "FULL_TIME",
      workLocation: item.workLocation || "REMOTE",
      loginEmail: item.loginEmail || "",
      role: item.role || "CONTENT_CREATOR",
    });
  }

  async function saveEdit() {
    if (!editingOnboarding) return;
    setOnboardingActionLoading(true);
    setError("");
    try {
      const updated = await api.updateOnboarding(editingOnboarding.id, editForm);
      setOnboarding(await api.adminOnboarding());
      setSelectedOnboarding((current: any) => current?.id === editingOnboarding.id ? updated : current);
      setEditingOnboarding(null);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setOnboardingActionLoading(false);
    }
  }

  async function deleteOnboarding(record = selectedOnboarding) {
    if (!record) return;
    if (!window.confirm(`Delete ${record.fullName} and all linked portal access?`)) return;
    setOnboardingActionLoading(true);
    setError("");
    try {
      await api.deleteOnboarding(record.id);
      setOnboarding((items) => items.filter((item) => item.id !== record.id));
      setSelectedOnboarding(null);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setOnboardingActionLoading(false);
    }
  }

  const [roleFilter, setRoleFilter] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [expandedUserId, setExpandedUserId] = useState<string | null>(null);
  const [educatorTracks, setEducatorTracks] = useState<Array<{ id: string; name: string; brandName?: string | null }>>([]);
  const [inviteMode, setInviteMode] = useState<"direct" | "hr">("direct");
  const [directInviteForm, setDirectInviteForm] = useState({ displayName: "", email: "", role: "CREATOR", educatorTrackId: "" });
  const [directInviteResult, setDirectInviteResult] = useState<{ activationUrl: string; loginEmail: string } | null>(null);
  const [resetLinkModal, setResetLinkModal] = useState<{ email: string; resetUrl: string } | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [editingMember, setEditingMember] = useState<TeamMember | null>(null);
  const [memberProfileForm, setMemberProfileForm] = useState({ displayName: "", email: "" });
  const [removingMember, setRemovingMember] = useState<TeamMember | null>(null);
  const [reassignToUserId, setReassignToUserId] = useState("");
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);

  const filtered = members.filter((member) => {
    const query = search.toLowerCase();
    const matchesQuery = !query || member.email.toLowerCase().includes(query) || (member.displayName ?? "").toLowerCase().includes(query);
    const matchesRole = !roleFilter || member.role === roleFilter;
    const isActive = (member as any).isActive !== false;
    const matchesStatus = !statusFilter || (statusFilter === "ACTIVE" ? isActive : !isActive);
    return matchesQuery && matchesRole && matchesStatus;
  });

  useEffect(() => {
    api.educators().then((list) => setEducatorTracks(list)).catch(() => {});
    fetchMe().then((me) => setCurrentUserId(me.id)).catch(() => {});
  }, []);

  async function openAuditLog() {
    setShowAuditModal(true);
    setAuditLoading(true);
    try {
      setAuditLogs(await api.teamAuditLogs());
    } catch (err: any) {
      setError(err.message);
    } finally {
      setAuditLoading(false);
    }
  }

  async function saveMemberProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!editingMember) return;
    setSaving(editingMember.id);
    setError("");
    try {
      await api.updateTeamMemberProfile(editingMember.id, {
        displayName: memberProfileForm.displayName,
        email: memberProfileForm.email,
      });
      setEditingMember(null);
      await load();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(null);
    }
  }

  async function confirmRemoveMember() {
    if (!removingMember) return;
    setSaving(removingMember.id);
    setError("");
    try {
      await api.removeTeamMember(removingMember.id, reassignToUserId || undefined);
      setRemovingMember(null);
      setReassignToUserId("");
      await load();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(null);
    }
  }

  async function resetPermissionsToDefault(member: TeamMember) {
    setSaving(member.id);
    setError("");
    try {
      await api.resetTeamPermissionsToDefault(member.id);
      await load();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(null);
    }
  }

  async function submitDirectInvite(e: React.FormEvent) {
    e.preventDefault();
    setCreatingInvite(true);
    setError("");
    try {
      const res = await api.directInviteTeamMember({
        displayName: directInviteForm.displayName,
        email: directInviteForm.email,
        role: directInviteForm.role,
        educatorTrackId: directInviteForm.role === "EDUCATOR" && directInviteForm.educatorTrackId ? directInviteForm.educatorTrackId : undefined,
      });
      setDirectInviteResult({ activationUrl: res.activationUrl, loginEmail: res.loginEmail });
      setDirectInviteForm({ displayName: "", email: "", role: "CREATOR", educatorTrackId: "" });
      await load();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setCreatingInvite(false);
    }
  }

  async function toggleMemberStatus(member: TeamMember) {
    const nextActive = (member as any).isActive === false;
    const actionLabel = nextActive ? "reactivate" : "suspend";
    if (!nextActive && !window.confirm(`Suspend ${member.displayName || member.email}? They will immediately lose dashboard access.`)) return;
    setSaving(member.id);
    setError("");
    try {
      await api.setTeamMemberStatus(member.id, nextActive);
      await load();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(null);
    }
  }

  async function handleResetPassword(member: TeamMember) {
    setSaving(member.id);
    setError("");
    try {
      const res = await api.resetTeamMemberPassword(member.id);
      setResetLinkModal(res);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(null);
    }
  }

  async function handleTrackAssign(member: TeamMember, educatorTrackId: string) {
    setSaving(member.id);
    setError("");
    try {
      await api.assignMemberEducatorTrack(member.id, educatorTrackId || null);
      await load();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(null);
    }
  }

  return (
    <div>
      <div className="page-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, marginBottom: 14 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <button
            type="button"
            onClick={() => navigate("/")}
            aria-label="Back to Overview"
            title="Back to Overview"
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              border: "1px solid var(--border)",
              background: "var(--bg-card)",
              color: "var(--text)",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              flexShrink: 0,
            }}
          >
            <ArrowLeft size={16} aria-hidden="true" />
          </button>
          <h1 style={{ margin: 0 }}>Team &amp; Permissions</h1>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
          <button
            type="button"
            onClick={openAuditLog}
            className="btn-secondary"
            style={{ whiteSpace: "nowrap" }}
          >
            Audit Log
          </button>
          <button
            onClick={() => { setInviteResult(null); setDirectInviteResult(null); setShowOnboarding(true); }}
            className="btn-primary"
            style={{ whiteSpace: "nowrap" }}
          >
            + Add Team Member
          </button>
        </div>
      </div>

      {onboarding.length > 0 && (
        <div className="card" style={{ marginBottom: 10, padding: "12px 16px" }}>
          <h2 style={{ fontSize: 14, marginBottom: 8 }}>Onboarding Invitations</h2>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {onboarding.map((item) => (
              <div key={item.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, border: "1px solid var(--border)", borderRadius: 8, padding: "7px 12px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <b style={{ fontSize: 13.5 }}>{item.fullName}</b>
                  <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>{item.personalEmail} · {item.employeeId}</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                  <span className={`badge ${item.status === "HR_VERIFIED" ? "badge-green" : item.status === "PERSONAL_DETAILS_SUBMITTED" ? "badge-blue" : "badge-yellow"}`}>{item.status.replace(/_/g, " ")}</span>
                  <button onClick={() => navigate(`/admin/team/${item.id}`)} className="btn-secondary" style={{ padding: "5px 10px", fontSize: 12 }}>View</button>
                  <button onClick={() => openEdit(item)} className="btn-secondary" style={{ padding: "5px 10px", fontSize: 12 }}>Edit</button>
                  <button onClick={() => deleteOnboarding(item)} className="btn-secondary" style={{ padding: "5px 10px", fontSize: 12, color: "var(--red)", borderColor: "rgba(239,68,68,.35)" }}>Delete</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="filter-bar" style={{ marginBottom: 10, padding: "10px 14px", display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search team member..." style={{ minWidth: 240, flex: "1 1 240px", height: 36, minHeight: 36 }} />
        <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} aria-label="Filter by role" style={{ minWidth: 145, height: 36, minHeight: 36 }}>
          <option value="">All Roles</option>
          {OPERATIONAL_ROLES.map((role) => (
            <option key={role} value={role}>{role.replace("_", " ")}</option>
          ))}
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter by status" style={{ minWidth: 145, height: 36, minHeight: 36 }}>
          <option value="">All Statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="SUSPENDED">Suspended</option>
        </select>
      </div>

      {error && <div style={{ background: "rgba(239,68,68,.1)", border: "1px solid var(--red)", borderRadius: 8, padding: "10px 14px", marginBottom: 16, color: "var(--red)" }}>{error}</div>}

      {loading ? <div className="loading">Loading team...</div> : (
        <div className="card team-table-card" style={{ padding: 0, overflow: "hidden" }}>
          <style>{`
            .team-table-card table th { padding: 9px 14px; font-size: 11px; }
            .team-table-card table td { padding: 10px 14px; }
          `}</style>
          <table style={{ width: "100%", tableLayout: "auto" }}>
            <thead>
              <tr>
                <th>Team member</th>
                <th>Role &amp; Track</th>
                <th>Permissions</th>
                <th style={{ textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={4} style={{ textAlign: "center", padding: 24, color: "var(--text-secondary)" }}>
                    No team members match the current filters.
                  </td>
                </tr>
              ) : filtered.map((member) => {
                const isActive = (member as any).isActive !== false;
                const isSelf = currentUserId === member.id;
                const invitePending = Boolean((member as any).invitePending);
                const lastLoginAt = (member as any).lastLoginAt as string | null | undefined;
                const assignedDeckCount = Number((member as any).assignedDeckCount ?? 0);
                const overdueDeckCount = Number((member as any).overdueDeckCount ?? 0);
                const enabledCount = PERMISSIONS.filter(([key]) => !!member.permissions[key]).length;
                const isExpanded = expandedUserId === member.id;
                const memberTracks: Array<{ id: string; name: string; brandName?: string | null }> = (member as any).educatorTracks || [];
                const currentTrackId = memberTracks[0]?.id || "";
                return (
                  <Fragment key={member.id}>
                    <tr style={{ opacity: isActive ? 1 : 0.68 }}>
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                          <span style={{ fontWeight: 700 }}>{member.displayName || member.email}</span>
                          {isSelf && <span className="badge badge-blue">You</span>}
                          <span className={`badge ${isActive ? "badge-green" : "badge-red"}`}>
                            {isActive ? "Active" : "Suspended"}
                          </span>
                          {invitePending && <span className="badge badge-yellow">Invite Pending</span>}
                        </div>
                        <div style={{ color: "var(--text-secondary)", fontSize: 12, marginTop: 2 }}>
                          {member.displayName ? `${member.email} · ` : ""}
                          {lastLoginAt ? `Last login ${new Date(lastLoginAt).toLocaleDateString()}` : "Never logged in"}
                          {assignedDeckCount > 0 && (
                            <>
                              {" · "}
                              <span style={{ color: overdueDeckCount > 0 ? "var(--red)" : "var(--text-secondary)", fontWeight: overdueDeckCount > 0 ? 600 : 400 }}>
                                {assignedDeckCount} {assignedDeckCount === 1 ? "deck" : "decks"}
                                {overdueDeckCount > 0 ? ` (${overdueDeckCount} overdue)` : ""}
                              </span>
                            </>
                          )}
                        </div>
                      </td>
                      <td>
                        {saving === member.id ? (
                          <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>Saving...</span>
                        ) : (
                          <div style={{ display: "flex", flexDirection: "column", gap: 6, alignItems: "flex-start" }}>
                            <select
                              value={OPERATIONAL_ROLES.includes(member.role as OperationalRole) ? member.role : "CREATOR"}
                              onChange={(e) => changeRole(member, e.target.value as OperationalRole)}
                              style={{ background: "var(--bg)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--text)", padding: "5px 10px", fontSize: 12.5, height: 34, minWidth: 140 }}
                            >
                              {OPERATIONAL_ROLES.map((role) => <option key={role} value={role}>{role.replace("_", " ")}</option>)}
                            </select>
                            {member.role === "EDUCATOR" && (
                              <select
                                value={currentTrackId}
                                onChange={(e) => handleTrackAssign(member, e.target.value)}
                                aria-label={`Educator track for ${member.displayName || member.email}`}
                                style={{ background: "var(--bg)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--text)", padding: "4px 10px", fontSize: 12, height: 32 }}
                              >
                                <option value="">Unassigned track</option>
                                {educatorTracks.map((t) => (
                                  <option key={t.id} value={t.id}>{t.brandName || t.name}</option>
                                ))}
                              </select>
                            )}
                          </div>
                        )}
                      </td>
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                          <span className="badge badge-blue">{enabledCount} / {PERMISSIONS.length} enabled</span>
                          <button
                            type="button"
                            className="btn-secondary"
                            style={{ padding: "5px 10px", fontSize: 12 }}
                            onClick={() => setExpandedUserId(isExpanded ? null : member.id)}
                          >
                            {isExpanded ? "Hide Permissions" : "Edit Permissions"}
                          </button>
                        </div>
                      </td>
                      <td style={{ textAlign: "right" }}>
                        <div style={{ display: "inline-flex", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
                          <button
                            type="button"
                            className="btn-secondary"
                            style={{ padding: "5px 10px", fontSize: 12 }}
                            disabled={saving === member.id}
                            onClick={() => {
                              setEditingMember(member);
                              setMemberProfileForm({
                                displayName: member.displayName || "",
                                email: member.email,
                              });
                            }}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn-secondary"
                            style={{ padding: "5px 10px", fontSize: 12 }}
                            disabled={saving === member.id}
                            onClick={() => handleResetPassword(member)}
                          >
                            Reset Password
                          </button>
                          <button
                            type="button"
                            className="btn-secondary"
                            title={isSelf ? "You cannot suspend your own account" : undefined}
                            style={{
                              padding: "5px 10px",
                              fontSize: 12,
                              borderColor: isActive ? "rgba(239,68,68,.35)" : "rgba(16,185,129,.4)",
                              color: isActive ? "var(--red)" : "var(--green)",
                            }}
                            disabled={saving === member.id || isSelf}
                            onClick={() => toggleMemberStatus(member)}
                          >
                            {isActive ? "Suspend" : "Reactivate"}
                          </button>
                          <button
                            type="button"
                            className="btn-secondary"
                            title={isSelf ? "You cannot remove your own account" : undefined}
                            style={{
                              padding: "5px 10px",
                              fontSize: 12,
                              borderColor: "rgba(239,68,68,.35)",
                              color: "var(--red)",
                            }}
                            disabled={saving === member.id || isSelf}
                            onClick={() => {
                              setRemovingMember(member);
                              setReassignToUserId("");
                            }}
                          >
                            Remove
                          </button>
                        </div>
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr key={`${member.id}-perms`}>
                        <td colSpan={4} style={{ background: "var(--bg-card-hover)", padding: 14 }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 10 }}>
                            <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-secondary)" }}>
                              Granular Permissions for {member.displayName || member.email}
                            </div>
                            <button
                              type="button"
                              className="btn-secondary"
                              style={{ padding: "4px 10px", fontSize: 11.5 }}
                              disabled={saving === member.id}
                              onClick={() => resetPermissionsToDefault(member)}
                            >
                              Reset to Role Defaults
                            </button>
                          </div>
                          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 10 }}>
                            {PERMISSIONS.map(([key, label]) => (
                              <label
                                key={key}
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: 8,
                                  padding: "8px 10px",
                                  border: "1px solid var(--border)",
                                  borderRadius: 8,
                                  background: "var(--bg-card)",
                                  cursor: "pointer",
                                  fontSize: 13,
                                }}
                              >
                                <input
                                  type="checkbox"
                                  aria-label={`${label} for ${member.displayName || member.email}`}
                                  checked={!!member.permissions[key]}
                                  disabled={saving === member.id}
                                  onChange={() => toggle(member, key)}
                                  style={{ width: 16, height: 16, cursor: "pointer", accentColor: "var(--accent)" }}
                                />
                                <span>{label}</span>
                              </label>
                            ))}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {selectedOnboarding && (
        <div style={{ position: "fixed", inset: 0, zIndex: 110, background: "rgba(0,0,0,.45)", display: "flex", justifyContent: "flex-end" }}>
          <div style={{ width: "min(620px, calc(100vw - 32px))", height: "100vh", overflowY: "auto", background: "var(--bg-card)", borderLeft: "1px solid var(--border)", padding: 24 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 18 }}>
              <div>
                <span className={`badge ${selectedOnboarding.status === "HR_VERIFIED" ? "badge-green" : selectedOnboarding.status === "PERSONAL_DETAILS_SUBMITTED" ? "badge-blue" : "badge-yellow"}`}>{selectedOnboarding.status.replace(/_/g, " ")}</span>
                <h2 style={{ fontSize: 22, marginTop: 10 }}>{selectedOnboarding.fullName}</h2>
                <p style={{ color: "var(--text-secondary)", fontSize: 13 }}>{selectedOnboarding.personalEmail} · {selectedOnboarding.employeeId}</p>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}>
                <button onClick={() => openEdit(selectedOnboarding)} style={{ border: "1px solid var(--blue)", background: "transparent", color: "var(--blue)", borderRadius: 8, padding: "8px 12px", cursor: "pointer", fontWeight: 700 }}>Edit</button>
                <button onClick={() => deleteOnboarding(selectedOnboarding)} style={{ border: "1px solid var(--red)", background: "transparent", color: "var(--red)", borderRadius: 8, padding: "8px 12px", cursor: "pointer", fontWeight: 700 }}>Delete</button>
                <button onClick={() => setSelectedOnboarding(null)} style={{ border: "1px solid var(--border)", background: "transparent", borderRadius: 8, padding: "8px 12px", cursor: "pointer" }}>Close</button>
              </div>
            </div>

            {selectedOnboarding.status === "PERSONAL_DETAILS_SUBMITTED" || selectedOnboarding.status === "HR_VERIFIED" || selectedOnboarding.status === "RETURNED_FOR_CORRECTION" ? (
              <>
                <h3 style={{ fontSize: 15, marginBottom: 10 }}>Personal & Contact Details</h3>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 18 }}>
                  {[
                    ["Full Name", selectedOnboarding.fullName],
                    ["Personal Email", selectedOnboarding.personalEmail],
                    ["Mobile", selectedOnboarding.phoneNumber],
                    ["Date of Birth", selectedOnboarding.dateOfBirth],
                    ["Current Address", selectedOnboarding.currentAddress],
                    ["Permanent Address", selectedOnboarding.permanentAddress],
                    ["Emergency Contact", selectedOnboarding.emergencyContactName],
                    ["Emergency Phone", selectedOnboarding.emergencyContactPhone],
                  ].map(([label, value]) => (
                    <div key={label} style={{ border: "1px solid var(--border)", borderRadius: 8, padding: 12 }}>
                      <div style={{ fontSize: 11, color: "var(--text-tertiary)", textTransform: "uppercase", marginBottom: 4 }}>{label}</div>
                      <div style={{ fontSize: 14, wordBreak: "break-word" }}>{value || "—"}</div>
                    </div>
                  ))}
                </div>

                {selectedOnboarding.profilePhotoUrl && (
                  <div style={{ marginBottom: 18 }}><div style={{ fontSize: 11, color: "var(--text-tertiary)", marginBottom: 6 }}>PROFILE PHOTOGRAPH</div><a href={selectedOnboarding.profilePhotoUrl} target="_blank" rel="noreferrer" style={{ color: "var(--accent)" }}>Open submitted photograph</a></div>
                )}

                {selectedOnboarding.status !== "HR_VERIFIED" && (
                  <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", borderTop: "1px solid var(--border)", paddingTop: 16 }}>
                    <button onClick={returnOnboarding} disabled={onboardingActionLoading} style={{ border: "1px solid var(--red)", background: "transparent", color: "var(--red)", borderRadius: 8, padding: "10px 14px", fontWeight: 700, cursor: "pointer" }}>Return for Correction</button>
                    <button onClick={verifyOnboarding} disabled={onboardingActionLoading} style={{ border: 0, background: "var(--green)", color: "#fff", borderRadius: 8, padding: "10px 14px", fontWeight: 700, cursor: "pointer" }}>{onboardingActionLoading ? "Saving..." : "Verify & Continue"}</button>
                  </div>
                )}
              </>
            ) : (
              <div className="empty-state"><h3>Details not submitted yet</h3><p>The employee has not completed the onboarding form.</p></div>
            )}

            {selectedOnboarding.status === "EMPLOYMENT_DETAILS_COMPLETE" && (
              <>
                <h3 style={{ fontSize: 15, marginBottom: 12 }}>Create Memorix Portal Account</h3>
                <p style={{ color: "var(--text-secondary)", fontSize: 13, marginBottom: 12 }}>Create the user securely and send a link for the employee to set their own password. No password is generated or displayed here.</p>
                {activationResult?.activationUrl ? (
                  <>
                    <div className="form-group"><label>Secure account activation link</label><input value={activationResult.activationUrl} readOnly /></div>
                    <a href={`mailto:${selectedOnboarding.personalEmail}?subject=Activate your Memorix portal account&body=${encodeURIComponent(`Hi ${selectedOnboarding.fullName},\n\nSet your Memorix password and activate your account here:\n${activationResult.activationUrl}\n\nDo not share this link.`)}`} style={{ display: "inline-block", border: "1px solid var(--border)", borderRadius: 8, padding: "10px 14px", fontWeight: 700, color: "var(--text)" }}>Send Activation Link</a>
                  </>
                ) : (
                  <button onClick={activateOnboardingAccount} disabled={onboardingActionLoading} style={{ border: 0, background: "var(--accent)", color: "#fff", borderRadius: 8, padding: "10px 14px", fontWeight: 700, cursor: "pointer" }}>{onboardingActionLoading ? "Creating Account..." : "Create Secure Portal Account"}</button>
                )}
              </>
            )}

            {selectedOnboarding.status === "HR_VERIFIED" && (
              <>
                <h3 style={{ fontSize: 15, marginBottom: 12 }}>Employment & Portal Setup</h3>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 16 }}>
                  <div className="form-group"><label>Department</label><select value={hrForm.department} onChange={(e) => setHrForm({ ...hrForm, department: e.target.value })}><option value="">Select department</option>{DEPARTMENT_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}</select></div>
                  <div className="form-group"><label>Designation</label><select value={hrForm.designation} onChange={(e) => setHrForm({ ...hrForm, designation: e.target.value })}><option value="">Select designation</option>{DESIGNATION_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}</select></div>
                  <div className="form-group"><label>Joining Date</label><input type="date" value={hrForm.joiningDate} onChange={(e) => setHrForm({ ...hrForm, joiningDate: e.target.value })} /></div>
                  <div className="form-group"><label>Employment Type</label><select value={hrForm.employmentType} onChange={(e) => setHrForm({ ...hrForm, employmentType: e.target.value })}><option value="FULL_TIME">Full-time</option><option value="PART_TIME">Part-time</option><option value="CONTRACT">Contract</option><option value="INTERNSHIP">Internship</option></select></div>
                  <div className="form-group"><label>Work Location</label><select value={hrForm.workLocation} onChange={(e) => setHrForm({ ...hrForm, workLocation: e.target.value })}><option value="REMOTE">Remote</option><option value="ON_SITE">On-site</option><option value="HYBRID">Hybrid</option></select></div>
                  <div className="form-group"><label>Login Email</label><input value={hrForm.loginEmail} onChange={(e) => setHrForm({ ...hrForm, loginEmail: e.target.value })} placeholder="Auto-generated if blank" /></div>
                </div>
              </>
            )}

            <div style={{ marginTop: 18, marginBottom: 18 }}>
              <h3 style={{ fontSize: 15, marginBottom: 10 }}>Payroll & Compliance Security</h3>
              <div style={{ border: "1px solid var(--border)", borderRadius: 8, padding: 12, background: "var(--bg-card-hover)" }}>
                <div style={{ fontSize: 13 }}><b>Status:</b> {selectedOnboarding.sensitiveEncrypted ? "Submitted and AES-256-GCM encrypted" : "Not submitted"}</div>
                <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 4 }}>PAN, Aadhaar, bank holder, account number, IFSC and bank name are masked and restricted.</div>
              </div>
            </div>

            <div style={{ marginBottom: 18 }}>
              <h3 style={{ fontSize: 15, marginBottom: 10 }}>Employment & System Information</h3>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                {[
                  ["Department", selectedOnboarding.department],
                  ["Designation", selectedOnboarding.designation],
                  ["Joining Date", selectedOnboarding.joiningDate],
                  ["Employment Type", selectedOnboarding.employmentType],
                  ["Work Location", selectedOnboarding.workLocation],
                  ["Portal Login", selectedOnboarding.loginEmail],
                  ["Memorix User ID", selectedOnboarding.memorixUserId],
                  ["Created At", selectedOnboarding.createdAt ? new Date(selectedOnboarding.createdAt).toLocaleString() : null],
                  ["Last Modified", selectedOnboarding.updatedAt ? new Date(selectedOnboarding.updatedAt).toLocaleString() : null],
                  ["Verified At", selectedOnboarding.verifiedAt ? new Date(selectedOnboarding.verifiedAt).toLocaleString() : null],
                  ["Account Activated", selectedOnboarding.accountActivatedAt ? new Date(selectedOnboarding.accountActivatedAt).toLocaleString() : "Pending"],
                  ["Offboarding Date", selectedOnboarding.offboardingDate ? new Date(selectedOnboarding.offboardingDate).toLocaleString() : "—"],
                ].map(([label, value]) => (
                  <div key={label} style={{ border: "1px solid var(--border)", borderRadius: 8, padding: 12 }}>
                    <div style={{ fontSize: 11, color: "var(--text-tertiary)", textTransform: "uppercase", marginBottom: 4 }}>{label}</div>
                    <div style={{ fontSize: 13, wordBreak: "break-word" }}>{value || "—"}</div>
                  </div>
                ))}
              </div>
            </div>

            <div style={{ marginBottom: 18 }}>
              <h3 style={{ fontSize: 15, marginBottom: 10 }}>Documents & Joining Formalities</h3>
              <div style={{ border: "1px solid var(--border)", borderRadius: 8, padding: 12, color: "var(--text-secondary)", fontSize: 13 }}>
                Offer Letter · Employment Agreement · NDA · IP Assignment · Code of Conduct · Qualifications · Experience Certificates · Other Supporting Documents
              </div>
            </div>

            {selectedOnboarding.status === "EMPLOYMENT_DETAILS_COMPLETE" && (
              <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", borderTop: "1px solid var(--border)", paddingTop: 16 }}>
                <button onClick={returnOnboarding} disabled={onboardingActionLoading} style={{ border: "1px solid var(--red)", background: "transparent", color: "var(--red)", borderRadius: 8, padding: "10px 14px", fontWeight: 700, cursor: "pointer" }}>Return for Correction</button>
                <button onClick={verifyOnboarding} disabled={onboardingActionLoading} style={{ border: 0, background: "var(--green)", color: "#fff", borderRadius: 8, padding: "10px 14px", fontWeight: 700, cursor: "pointer" }}>{onboardingActionLoading ? "Saving..." : "Verify & Continue"}</button>
              </div>
            )}
          </div>
        </div>
      )}

      {editingOnboarding && (
        <div style={{ position: "fixed", inset: 0, zIndex: 120, background: "rgba(0,0,0,.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
          <div style={{ width: 720, maxWidth: "100%", maxHeight: "90vh", overflowY: "auto", background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 12, padding: 24 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
              <div><h2 style={{ fontSize: 18 }}>Edit Employee Profile</h2><p style={{ color: "var(--text-secondary)", fontSize: 12 }}>{editingOnboarding.employeeId}</p></div>
              <button onClick={() => setEditingOnboarding(null)} style={{ border: 0, background: "none", cursor: "pointer", color: "var(--text-secondary)" }}>Close</button>
            </div>

            <h3 style={{ fontSize: 14, marginBottom: 10 }}>Personal & Contact</h3>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 16 }}>
              <div className="form-group"><label>Full Name</label><input value={editForm.fullName || ""} onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })} /></div>
              <div className="form-group"><label>Personal Email</label><input type="email" value={editForm.personalEmail || ""} onChange={(e) => setEditForm({ ...editForm, personalEmail: e.target.value })} /></div>
              <div className="form-group"><label>Mobile Number</label><input value={editForm.phoneNumber || ""} onChange={(e) => setEditForm({ ...editForm, phoneNumber: e.target.value })} /></div>
              <div className="form-group"><label>Date of Birth</label><input type="date" value={editForm.dateOfBirth || ""} onChange={(e) => setEditForm({ ...editForm, dateOfBirth: e.target.value })} /></div>
              <div className="form-group"><label>Emergency Contact Name</label><input value={editForm.emergencyContactName || ""} onChange={(e) => setEditForm({ ...editForm, emergencyContactName: e.target.value })} /></div>
              <div className="form-group"><label>Emergency Contact Number</label><input value={editForm.emergencyContactPhone || ""} onChange={(e) => setEditForm({ ...editForm, emergencyContactPhone: e.target.value })} /></div>
              <div className="form-group"><label>Current Address</label><textarea value={editForm.currentAddress || ""} onChange={(e) => setEditForm({ ...editForm, currentAddress: e.target.value })} /></div>
              <div className="form-group"><label>Permanent Address</label><textarea value={editForm.permanentAddress || ""} onChange={(e) => setEditForm({ ...editForm, permanentAddress: e.target.value })} /></div>
            </div>

            <h3 style={{ fontSize: 14, marginBottom: 10 }}>Employment & Account</h3>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 16 }}>
              <div className="form-group"><label>Department</label><select value={editForm.department || ""} onChange={(e) => setEditForm({ ...editForm, department: e.target.value })}><option value="">Select department</option>{DEPARTMENT_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}</select></div>
              <div className="form-group"><label>Designation</label><select value={editForm.designation || ""} onChange={(e) => setEditForm({ ...editForm, designation: e.target.value })}><option value="">Select designation</option>{DESIGNATION_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}</select></div>
              <div className="form-group"><label>Joining Date</label><input type="date" value={editForm.joiningDate || ""} onChange={(e) => setEditForm({ ...editForm, joiningDate: e.target.value })} /></div>
              <div className="form-group"><label>Employment Type</label><select value={editForm.employmentType || "FULL_TIME"} onChange={(e) => setEditForm({ ...editForm, employmentType: e.target.value })}><option value="FULL_TIME">Full-time</option><option value="PART_TIME">Part-time</option><option value="CONTRACT">Contract</option><option value="INTERNSHIP">Internship</option></select></div>
              <div className="form-group"><label>Work Location</label><select value={editForm.workLocation || "REMOTE"} onChange={(e) => setEditForm({ ...editForm, workLocation: e.target.value })}><option value="REMOTE">Remote</option><option value="ON_SITE">On-site</option><option value="HYBRID">Hybrid</option></select></div>
              <div className="form-group"><label>Login Email</label><input type="email" value={editForm.loginEmail || ""} onChange={(e) => setEditForm({ ...editForm, loginEmail: e.target.value })} /></div>
              <div className="form-group"><label>Role</label><select value={editForm.role || "CONTENT_CREATOR"} onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}><option value="CONTENT_CREATOR">Content Creator</option><option value="INTERNAL_REVIEWER">Internal Reviewer</option><option value="EDUCATOR_APPROVER">Educator Approver</option><option value="OPERATIONS_MANAGER">Operations Manager</option><option value="ACADEMIC_ADMIN">Academic Admin</option><option value="SUPER_ADMIN">Super Admin</option></select></div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button onClick={() => setEditingOnboarding(null)} style={{ border: "1px solid var(--border)", background: "transparent", borderRadius: 8, padding: "10px 14px", cursor: "pointer" }}>Cancel</button>
              <button onClick={saveEdit} disabled={onboardingActionLoading} style={{ border: 0, background: "var(--accent)", color: "#fff", borderRadius: 8, padding: "10px 14px", fontWeight: 700, cursor: "pointer" }}>{onboardingActionLoading ? "Saving..." : "Save Changes"}</button>
            </div>
          </div>
        </div>
      )}

      {showOnboarding && (
        <div style={{ position: "fixed", inset: 0, zIndex: 100, background: "rgba(0,0,0,.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
          <div style={{ width: 520, maxWidth: "100%", background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 12, padding: 24 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <h2 style={{ fontSize: 18 }}>Add Team Member</h2>
              <button onClick={() => setShowOnboarding(false)} style={{ border: 0, background: "none", cursor: "pointer", color: "var(--text-secondary)" }}>Close</button>
            </div>

            <div style={{ display: "flex", gap: 8, marginBottom: 18, borderBottom: "1px solid var(--border)", paddingBottom: 10 }}>
              <button
                type="button"
                className={inviteMode === "direct" ? "btn-primary" : "btn-secondary"}
                style={{ flex: 1, padding: "8px 12px", fontSize: 13 }}
                onClick={() => { setInviteMode("direct"); setInviteResult(null); setDirectInviteResult(null); }}
              >
                Quick Direct Invite
              </button>
              <button
                type="button"
                className={inviteMode === "hr" ? "btn-primary" : "btn-secondary"}
                style={{ flex: 1, padding: "8px 12px", fontSize: 13 }}
                onClick={() => { setInviteMode("hr"); setInviteResult(null); setDirectInviteResult(null); }}
              >
                Full HR Onboarding
              </button>
            </div>

            {inviteMode === "direct" ? (
              directInviteResult ? (
                <div>
                  <div style={{ padding: 14, borderRadius: 8, background: "var(--green-subtle)", color: "var(--green)", marginBottom: 16 }}>
                    Portal account created for <b>{directInviteResult.loginEmail}</b>
                  </div>
                  <div className="form-group">
                    <label>Password setup link (valid 24 hours)</label>
                    <input value={directInviteResult.activationUrl} readOnly style={{ width: "100%" }} />
                  </div>
                  <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                    <button onClick={() => copyInvite(directInviteResult.activationUrl)} className="btn-primary">Copy Setup Link</button>
                    <a
                      href={`mailto:${directInviteResult.loginEmail}?subject=Your Memorix portal account&body=${encodeURIComponent(`Hi,\n\nSet your Memorix password and sign in here:\n${directInviteResult.activationUrl}\n\nThank you.`)}`}
                      className="btn-secondary"
                      style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}
                    >Share by Email</a>
                  </div>
                </div>
              ) : (
                <form onSubmit={submitDirectInvite}>
                  <div className="form-group">
                    <label>Display Name *</label>
                    <input value={directInviteForm.displayName} onChange={(e) => setDirectInviteForm({ ...directInviteForm, displayName: e.target.value })} placeholder="e.g. Dr. Aditi Verma" required style={{ width: "100%" }} />
                  </div>
                  <div className="form-group">
                    <label>Login Email *</label>
                    <input type="email" value={directInviteForm.email} onChange={(e) => setDirectInviteForm({ ...directInviteForm, email: e.target.value })} placeholder="name@memorix.app" required style={{ width: "100%" }} />
                  </div>
                  <div className="form-group">
                    <label>Operational Role *</label>
                    <select value={directInviteForm.role} onChange={(e) => setDirectInviteForm({ ...directInviteForm, role: e.target.value })} style={{ width: "100%" }}>
                      {OPERATIONAL_ROLES.map((r) => (
                        <option key={r} value={r}>{r.replace("_", " ")}</option>
                      ))}
                    </select>
                  </div>
                  {directInviteForm.role === "EDUCATOR" && (
                    <div className="form-group">
                      <label>Assign Educator Track (optional)</label>
                      <select value={directInviteForm.educatorTrackId} onChange={(e) => setDirectInviteForm({ ...directInviteForm, educatorTrackId: e.target.value })} style={{ width: "100%" }}>
                        <option value="">Select track later</option>
                        {educatorTracks.map((t) => (
                          <option key={t.id} value={t.id}>{t.brandName || t.name}</option>
                        ))}
                      </select>
                    </div>
                  )}
                  <button type="submit" disabled={!directInviteForm.displayName.trim() || !directInviteForm.email.trim() || creatingInvite} className="btn-primary" style={{ width: "100%", padding: "12px" }}>
                    {creatingInvite ? "Creating Account..." : "Create Account & Setup Link"}
                  </button>
                  <p style={{ marginTop: 12, fontSize: 12, color: "var(--text-secondary)" }}>Creates the portal account immediately with role defaults and generates a 24-hour password setup link—no HR KYC required.</p>
                </form>
              )
            ) : inviteResult ? (
              <div>
                <div style={{ padding: 14, borderRadius: 8, background: "var(--green-subtle)", color: "var(--green)", marginBottom: 16 }}>
                  Invitation created for <b>{inviteResult.fullName}</b> · Employee ID: <b>{inviteResult.employeeId}</b>
                </div>
                <div className="form-group">
                  <label>Secure employee onboarding link</label>
                  <input value={inviteResult.inviteUrl} readOnly style={{ width: "100%" }} />
                </div>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <button onClick={() => copyInvite(inviteResult.inviteUrl)} className="btn-primary">Copy Link</button>
                  <a
                    href={`mailto:${inviteResult.personalEmail}?subject=Your Memorix onboarding link&body=${encodeURIComponent(`Hi ${inviteResult.fullName},\n\nPlease complete your Memorix onboarding form here:\n${inviteResult.inviteUrl}\n\nThank you.`)}`}
                    className="btn-secondary"
                    style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}
                  >Share by Email</a>
                </div>
              </div>
            ) : (
              <>
                <div className="form-group"><label>Full Name *</label><input value={inviteName} onChange={(e) => setInviteName(e.target.value)} placeholder="Employee full name" style={{ width: "100%" }} /></div>
                <div className="form-group"><label>Personal Email ID *</label><input type="email" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} placeholder="employee@example.com" style={{ width: "100%" }} /></div>
                <div className="form-group">
                  <label>Initial Role *</label>
                  <select value={inviteRole} onChange={(e) => setInviteRole(e.target.value)} style={{ width: "100%" }}>
                    <option value="CONTENT_CREATOR">Content Creator</option>
                    <option value="INTERNAL_REVIEWER">Internal Reviewer</option>
                    <option value="EDUCATOR_APPROVER">Educator Approver</option>
                    <option value="OPERATIONS_MANAGER">Operations Manager</option>
                    <option value="ACADEMIC_ADMIN">Academic Admin</option>
                    <option value="STUDENT_SUPPORT">Student Support</option>
                    <option value="VIEWER_ANALYST">Viewer / Analyst</option>
                    <option value="SUPER_ADMIN">Super Admin</option>
                  </select>
                </div>
                <button onClick={createInvite} disabled={!inviteName.trim() || !inviteEmail.trim() || creatingInvite} className="btn-primary" style={{ width: "100%", padding: "12px" }}>{creatingInvite ? "Creating Invitation..." : "Create & Share Onboarding Link"}</button>
                <p style={{ marginTop: 12, fontSize: 12, color: "var(--text-secondary)" }}>The employee completes personal and contact details through the secure link. Payroll, role, portal activation, and documents remain HR-controlled.</p>
              </>
            )}
          </div>
        </div>
      )}

      {resetLinkModal && (
        <div style={{ position: "fixed", inset: 0, zIndex: 130, background: "rgba(0,0,0,.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
          <div style={{ width: 480, maxWidth: "100%", background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 12, padding: 24 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <h2 style={{ fontSize: 18 }}>Password Reset Link</h2>
              <button onClick={() => setResetLinkModal(null)} style={{ border: 0, background: "none", cursor: "pointer", color: "var(--text-secondary)" }}>Close</button>
            </div>
            <p style={{ fontSize: 13, color: "var(--text-secondary)", marginBottom: 12 }}>
              Share this 24-hour reset link with <b>{resetLinkModal.email}</b> so they can set a new password.
            </p>
            <div className="form-group">
              <label>Reset Link</label>
              <input value={resetLinkModal.resetUrl} readOnly style={{ width: "100%" }} />
            </div>
            <div style={{ display: "flex", gap: 10 }}>
              <button onClick={() => copyInvite(resetLinkModal.resetUrl)} className="btn-primary">Copy Link</button>
              <a
                href={`mailto:${resetLinkModal.email}?subject=Reset your Memorix password&body=${encodeURIComponent(`Reset your Memorix password here:\n${resetLinkModal.resetUrl}\n\nThis link expires in 24 hours.`)}`}
                className="btn-secondary"
                style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}
              >Open Email</a>
            </div>
          </div>
        </div>
      )}

      {editingMember && (
        <div style={{ position: "fixed", inset: 0, zIndex: 130, background: "rgba(0,0,0,.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
          <div style={{ width: 460, maxWidth: "100%", background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 12, padding: 24 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <h2 style={{ fontSize: 18 }}>Edit Team Member</h2>
              <button onClick={() => setEditingMember(null)} style={{ border: 0, background: "none", cursor: "pointer", color: "var(--text-secondary)" }}>Close</button>
            </div>
            <form onSubmit={saveMemberProfile}>
              <div className="form-group">
                <label>Display Name *</label>
                <input value={memberProfileForm.displayName} onChange={(e) => setMemberProfileForm({ ...memberProfileForm, displayName: e.target.value })} required />
              </div>
              <div className="form-group">
                <label>Email *</label>
                <input type="email" value={memberProfileForm.email} onChange={(e) => setMemberProfileForm({ ...memberProfileForm, email: e.target.value })} required />
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
                <button type="button" className="btn-secondary" onClick={() => setEditingMember(null)}>Cancel</button>
                <button type="submit" className="btn-primary" disabled={saving === editingMember.id}>
                  {saving === editingMember.id ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {removingMember && (
        <div style={{ position: "fixed", inset: 0, zIndex: 130, background: "rgba(0,0,0,.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
          <div style={{ width: 480, maxWidth: "100%", background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 12, padding: 24 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <h2 style={{ fontSize: 18 }}>Remove from Team</h2>
              <button onClick={() => setRemovingMember(null)} style={{ border: 0, background: "none", cursor: "pointer", color: "var(--text-secondary)" }}>Close</button>
            </div>
            <p style={{ fontSize: 13, color: "var(--text-secondary)", marginBottom: 14 }}>
              Removing <b>{removingMember.displayName || removingMember.email}</b> revokes all dashboard access and demotes their account to Student.
            </p>
            {Number((removingMember as any).assignedDeckCount ?? 0) > 0 && (
              <div className="form-group">
                <label>Reassign {(removingMember as any).assignedDeckCount} active deck(s) to (optional)</label>
                <select value={reassignToUserId} onChange={(e) => setReassignToUserId(e.target.value)}>
                  <option value="">Leave unassigned</option>
                  {members.filter((m) => m.id !== removingMember.id && (m as any).isActive !== false).map((m) => (
                    <option key={m.id} value={m.id}>{m.displayName || m.email} ({m.role})</option>
                  ))}
                </select>
              </div>
            )}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button type="button" className="btn-secondary" onClick={() => setRemovingMember(null)}>Cancel</button>
              <button
                type="button"
                className="btn-secondary"
                style={{ borderColor: "rgba(239,68,68,.5)", color: "var(--red)" }}
                disabled={saving === removingMember.id}
                onClick={confirmRemoveMember}
              >
                {saving === removingMember.id ? "Removing..." : "Confirm Remove"}
              </button>
            </div>
          </div>
        </div>
      )}

      {showAuditModal && (
        <div style={{ position: "fixed", inset: 0, zIndex: 130, background: "rgba(0,0,0,.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
          <div style={{ width: 680, maxWidth: "100%", maxHeight: "85vh", overflowY: "auto", background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 12, padding: 24 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <h2 style={{ fontSize: 18 }}>Team Activity &amp; Audit Log</h2>
              <button onClick={() => setShowAuditModal(false)} style={{ border: 0, background: "none", cursor: "pointer", color: "var(--text-secondary)" }}>Close</button>
            </div>
            {auditLoading ? (
              <div className="loading">Loading audit log...</div>
            ) : auditLogs.length === 0 ? (
              <div style={{ padding: 24, textAlign: "center", color: "var(--text-secondary)", fontSize: 13 }}>
                No team audit events recorded yet. Role, permission, profile, and status changes will appear here.
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {auditLogs.map((log) => (
                  <div key={log.id} style={{ border: "1px solid var(--border)", borderRadius: 8, padding: "10px 12px", fontSize: 13 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 4 }}>
                      <span className="badge badge-blue">{String(log.action).replace(/_/g, " ")}</span>
                      <span style={{ fontSize: 11.5, color: "var(--text-tertiary)" }}>{new Date(log.createdAt).toLocaleString()}</span>
                    </div>
                    <div>
                      <b>{log.actor?.displayName || log.actor?.email || log.actorUserId}</b>
                      {" → "}
                      <b>{log.target?.displayName || log.target?.email || log.targetUserId}</b>
                    </div>
                    {log.details && (
                      <div style={{ fontSize: 11.5, color: "var(--text-secondary)", marginTop: 3 }}>
                        {JSON.stringify(log.details)}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
