import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";

const OPERATIONAL_ROLES = ["CREATOR", "CONTENT_LEAD", "ADMIN"] as const;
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

  const filtered = members.filter((member) => {
    const query = search.toLowerCase();
    return !query || member.email.toLowerCase().includes(query) || (member.displayName ?? "").toLowerCase().includes(query);
  });

  return (
    <div>
      <div className="page-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16 }}>
        <div>
          <h1>Team & Permissions</h1>
          <p>Control team access, onboarding, roles, and operational permissions</p>
        </div>
        <button
          onClick={() => { setInviteResult(null); setShowOnboarding(true); }}
          style={{ background: "var(--accent)", color: "#fff", border: 0, borderRadius: 8, padding: "10px 16px", fontWeight: 700, cursor: "pointer" }}
        >
          + Add Team Member
        </button>
      </div>

      {onboarding.length > 0 && (
        <div className="card" style={{ marginBottom: 16 }}>
          <h2 style={{ fontSize: 16, marginBottom: 12 }}>Onboarding Invitations</h2>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {onboarding.map((item) => (
              <div key={item.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, border: "1px solid var(--border)", borderRadius: 8, padding: 12 }}>
                <div>
                  <b>{item.fullName}</b>
                  <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>{item.personalEmail} · {item.employeeId}</div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span className={`badge ${item.status === "HR_VERIFIED" ? "badge-green" : item.status === "PERSONAL_DETAILS_SUBMITTED" ? "badge-blue" : "badge-yellow"}`}>{item.status.replace(/_/g, " ")}</span>
                  <button onClick={() => navigate(`/admin/team/${item.id}`)} style={{ border: "1px solid var(--border)", background: "transparent", color: "var(--text)", borderRadius: 8, padding: "7px 10px", cursor: "pointer", fontWeight: 700 }}>View</button>
                  <button onClick={() => openEdit(item)} style={{ border: "1px solid var(--blue)", background: "transparent", color: "var(--blue)", borderRadius: 8, padding: "7px 10px", cursor: "pointer", fontWeight: 700 }}>Edit</button>
                  <button onClick={() => deleteOnboarding(item)} style={{ border: "1px solid var(--red)", background: "transparent", color: "var(--red)", borderRadius: 8, padding: "7px 10px", cursor: "pointer", fontWeight: 700 }}>Delete</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="filter-bar" style={{ marginBottom: 16 }}>
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search team member..." style={{ minWidth: 280 }} />
      </div>

      {error && <div style={{ background: "rgba(239,68,68,.1)", border: "1px solid var(--red)", borderRadius: 8, padding: "10px 14px", marginBottom: 16, color: "var(--red)" }}>{error}</div>}

      {loading ? <div className="loading">Loading team...</div> : (
        <div className="card" style={{ padding: 0, overflowX: "auto" }}>
          <table>
            <thead>
              <tr>
                <th>Team member</th>
                <th>Role</th>
                {PERMISSIONS.map(([key, label]) => <th key={key} style={{ textAlign: "center", maxWidth: 130 }}>{label}</th>)}
              </tr>
            </thead>
            <tbody>
              {filtered.map((member) => (
                <tr key={member.id}>
                  <td>
                    <div style={{ fontWeight: 700 }}>{member.displayName || member.email}</div>
                    {member.displayName && <div style={{ color: "var(--text-secondary)", fontSize: 12 }}>{member.email}</div>}
                  </td>
                  <td>
                    {saving === member.id ? (
                      <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>Saving...</span>
                    ) : (
                      <select
                        value={OPERATIONAL_ROLES.includes(member.role as OperationalRole) ? member.role : "CREATOR"}
                        onChange={(e) => changeRole(member, e.target.value as OperationalRole)}
                        style={{ background: "var(--bg)", border: "1px solid var(--border)", borderRadius: 6, color: "var(--text)", padding: "5px 8px", fontSize: 12 }}
                      >
                        {OPERATIONAL_ROLES.map((role) => <option key={role} value={role}>{role.replace("_", " ")}</option>)}
                      </select>
                    )}
                  </td>
                  {PERMISSIONS.map(([key, label]) => (
                    <td key={key} style={{ textAlign: "center" }}>
                      <input
                        type="checkbox"
                        aria-label={`${label} for ${member.displayName || member.email}`}
                        checked={!!member.permissions[key]}
                        disabled={saving === member.id}
                        onChange={() => toggle(member, key)}
                        style={{ width: 18, height: 18, cursor: "pointer", accentColor: "var(--accent)" }}
                      />
                    </td>
                  ))}
                </tr>
              ))}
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
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
              <h2 style={{ fontSize: 18 }}>Add Team Member</h2>
              <button onClick={() => setShowOnboarding(false)} style={{ border: 0, background: "none", cursor: "pointer", color: "var(--text-secondary)" }}>Close</button>
            </div>

            {inviteResult ? (
              <div>
                <div style={{ padding: 14, borderRadius: 8, background: "var(--green-subtle)", color: "var(--green)", marginBottom: 16 }}>
                  Invitation created for <b>{inviteResult.fullName}</b> · Employee ID: <b>{inviteResult.employeeId}</b>
                </div>
                <div className="form-group">
                  <label>Secure employee onboarding link</label>
                  <input value={inviteResult.inviteUrl} readOnly style={{ width: "100%" }} />
                </div>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <button onClick={() => copyInvite(inviteResult.inviteUrl)} style={{ background: "var(--accent)", color: "#fff", border: 0, borderRadius: 8, padding: "10px 14px", fontWeight: 700, cursor: "pointer" }}>Copy Link</button>
                  <a
                    href={`mailto:${inviteResult.personalEmail}?subject=Your Memorix onboarding link&body=${encodeURIComponent(`Hi ${inviteResult.fullName},\n\nPlease complete your Memorix onboarding form here:\n${inviteResult.inviteUrl}\n\nThank you.`)}`}
                    style={{ border: "1px solid var(--border)", borderRadius: 8, padding: "10px 14px", color: "var(--text)", fontWeight: 700 }}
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
                <button onClick={createInvite} disabled={!inviteName.trim() || !inviteEmail.trim() || creatingInvite} style={{ width: "100%", background: "var(--accent)", color: "#fff", border: 0, borderRadius: 8, padding: "12px", fontWeight: 700, cursor: "pointer" }}>{creatingInvite ? "Creating Invitation..." : "Create & Share Onboarding Link"}</button>
                <p style={{ marginTop: 12, fontSize: 12, color: "var(--text-secondary)" }}>The employee completes personal and contact details through the secure link. Payroll, role, portal activation, and documents remain HR-controlled.</p>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
