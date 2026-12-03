import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../api";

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

export function EmployeeProfilePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [employee, setEmployee] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState<Record<string, string>>({});
  const [uploadingDocument, setUploadingDocument] = useState<string | null>(null);

  const documentTypes = [
    "Offer / Appointment Letter",
    "Employment Agreement",
    "NDA / Confidentiality Agreement",
    "IP Assignment Agreement",
    "Code of Conduct Acknowledgement",
    "Educational Qualifications",
    "Experience Certificates",
    "Other Supporting Documents",
  ];

  async function load() {
    setLoading(true);
    try {
      const records = await api.adminOnboarding();
      const match = records.find((item: any) => item.id === id);
      if (!match) throw new Error("Employee record not found.");
      setEmployee(match);
      setForm({
        fullName: match.fullName || "",
        personalEmail: match.personalEmail || "",
        phoneNumber: match.phoneNumber || "",
        dateOfBirth: match.dateOfBirth || "",
        currentAddress: match.currentAddress || "",
        permanentAddress: match.permanentAddress || "",
        emergencyContactName: match.emergencyContactName || "",
        emergencyContactPhone: match.emergencyContactPhone || "",
        department: match.department || "",
        designation: match.designation || "",
        joiningDate: match.joiningDate || "",
        employmentType: match.employmentType || "FULL_TIME",
        workLocation: match.workLocation || "REMOTE",
        loginEmail: match.loginEmail || "",
        role: match.role || "CONTENT_CREATOR",
      });
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, [id]);

  async function save() {
    if (!employee) return;
    setSaving(true);
    setError("");
    try {
      const updated = await api.updateOnboarding(employee.id, form);
      setEmployee(updated);
      setEditing(false);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!employee) return;
    if (!window.confirm(`Delete ${employee.fullName} and all linked portal access?`)) return;
    try {
      await api.deleteOnboarding(employee.id);
      navigate("/admin/users");
    } catch (e: any) {
      setError(e.message);
    }
  }

  if (loading) return <div className="loading">Loading employee profile...</div>;
  if (error && !employee) return <div className="empty-state"><h3>Unable to open employee</h3><p>{error}</p></div>;
  if (!employee) return null;

  const fields = (items: [string, any][], onClick?: () => void) => (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
      {items.map(([label, value]) => (
        <button key={label} type="button" onClick={onClick} style={{ border: "1px solid var(--border)", borderRadius: 10, padding: 14, background: "var(--bg-card)", color: "var(--text)", textAlign: "left", cursor: onClick ? "pointer" : "default" }}>
          <div style={{ fontSize: 11, color: "var(--text-tertiary)", textTransform: "uppercase", letterSpacing: ".04em", marginBottom: 5 }}>{label}</div>
          <div style={{ fontSize: 14, wordBreak: "break-word" }}>{value || "Click to add"}</div>
        </button>
      ))}
    </div>
  );

  const inputStyle: React.CSSProperties = { width: "100%" };
  const uploadedUrl = (url?: string) => {
    if (!url) return "";
    if (/^https?:\/\//i.test(url)) return url;
    return url.startsWith("/uploads/") ? `http://localhost:4000${url}` : url;
  };

  return (
    <div>
      <div className="page-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16 }}>
        <div>
          <button onClick={() => navigate("/admin/users")} style={{ border: 0, background: "none", color: "var(--accent)", cursor: "pointer", padding: 0, marginBottom: 8 }}>← Back to Team & Permissions</button>
          {employee.profilePhotoUrl && (
            <img src={uploadedUrl(employee.profilePhotoUrl)} alt={employee.fullName} style={{ width: 84, height: 84, borderRadius: 16, objectFit: "cover", border: "1px solid var(--border)", marginBottom: 10 }} />
          )}
          <h1>{employee.fullName}</h1>
          <p>{employee.personalEmail} · {employee.employeeId}</p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button onClick={() => setEditing(true)} style={{ border: "1px solid var(--blue)", background: "transparent", color: "var(--blue)", borderRadius: 8, padding: "9px 14px", fontWeight: 700, cursor: "pointer" }}>Edit Employee</button>
          <button onClick={remove} style={{ border: "1px solid var(--red)", background: "transparent", color: "var(--red)", borderRadius: 8, padding: "9px 14px", fontWeight: 700, cursor: "pointer" }}>Delete Employee</button>
        </div>
      </div>

      {error && <div style={{ background: "rgba(239,68,68,.1)", border: "1px solid var(--red)", borderRadius: 8, padding: "10px 14px", marginBottom: 16, color: "var(--red)" }}>{error}</div>}

      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <section className="card">
          <h2 style={{ fontSize: 17, marginBottom: 14 }}>Personal & Contact Details</h2>
          {fields([
            ["Full Name", employee.fullName], ["Personal Email", employee.personalEmail], ["Mobile Number", employee.phoneNumber], ["Date of Birth", employee.dateOfBirth],
            ["Current Address", employee.currentAddress], ["Permanent Address", employee.permanentAddress], ["Emergency Contact", employee.emergencyContactName], ["Emergency Phone", employee.emergencyContactPhone],
          ], () => setEditing(true))}
        </section>

        <section className="card">
          <h2 style={{ fontSize: 17, marginBottom: 14 }}>Identity, Payroll & Compliance</h2>
          <div style={{ padding: 12, borderRadius: 8, background: "var(--green-subtle)", color: "var(--green)", marginBottom: 12, fontSize: 13 }}>
            <b>{employee.sensitiveEncrypted ? "Submitted and encrypted with AES-256-GCM" : "Payroll details not submitted"}</b>
          </div>
          {fields([
            ["PAN", employee.sensitiveEncrypted ? "••••••••" : "—"], ["Aadhaar", employee.sensitiveEncrypted ? "•••• •••• ••••" : "—"],
            ["Bank Account", employee.sensitiveEncrypted ? "••••••••••" : "—"], ["Bank Details", employee.sensitiveEncrypted ? "Encrypted and restricted" : "—"],
          ])}
        </section>

        <section className="card">
          <h2 style={{ fontSize: 17, marginBottom: 14 }}>Employment Information</h2>
          {fields([
            ["Employee ID", employee.employeeId], ["Department", employee.department], ["Designation", employee.designation], ["Joining Date", employee.joiningDate],
            ["Employment Type", employee.employmentType], ["Work Location", employee.workLocation], ["Reporting Manager", employee.reportingManagerId], ["Role", employee.role],
          ], () => setEditing(true))}
        </section>

        <section className="card">
          <h2 style={{ fontSize: 17, marginBottom: 14 }}>Memorix Portal Account</h2>
          {fields([
            ["Memorix User ID", employee.memorixUserId], ["Login Email", employee.loginEmail], ["Account Status", employee.status],
            ["Submitted At", employee.personalCompletedAt ? new Date(employee.personalCompletedAt).toLocaleString() : null], ["Verified At", employee.verifiedAt ? new Date(employee.verifiedAt).toLocaleString() : null],
            ["Activated At", employee.accountActivatedAt ? new Date(employee.accountActivatedAt).toLocaleString() : "Pending"], ["Created At", employee.createdAt ? new Date(employee.createdAt).toLocaleString() : null], ["Last Modified", employee.updatedAt ? new Date(employee.updatedAt).toLocaleString() : null],
          ], () => setEditing(true))}
        </section>

        <section className="card">
          <h2 style={{ fontSize: 17, marginBottom: 14 }}>Documents & Joining Formalities</h2>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {documentTypes.map((type, index) => {
              const document = (employee.documents || []).find((item: any) => item.type === type);
              return (
                <div key={type} style={{ display: "grid", gridTemplateColumns: "36px 1fr auto", alignItems: "center", gap: 12, border: "1px solid var(--border)", borderRadius: 10, padding: 12 }}>
                  <div style={{ width: 28, height: 28, borderRadius: 8, background: document ? "var(--green-subtle)" : "var(--bg)", color: document ? "var(--green)" : "var(--text-tertiary)", display: "grid", placeItems: "center", fontWeight: 800, fontSize: 12 }}>{index + 1}</div>
                  <div>
                    <div style={{ fontWeight: 650, fontSize: 14 }}>{type}</div>
                    {document ? <a href={uploadedUrl(document.url)} target="_blank" rel="noreferrer" style={{ fontSize: 12, color: "var(--accent)" }}>{document.name}</a> : <div style={{ fontSize: 12, color: "var(--text-tertiary)" }}>PDF not uploaded</div>}
                  </div>
                  <label style={{ border: "1px solid var(--border)", borderRadius: 8, padding: "8px 10px", cursor: "pointer", fontSize: 12, fontWeight: 700 }}>
                    {uploadingDocument === type ? "Uploading..." : document ? "Replace PDF" : "Upload PDF"}
                    <input
                      type="file"
                      accept="application/pdf,.pdf"
                      style={{ display: "none" }}
                      disabled={uploadingDocument === type}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        if (file.type !== "application/pdf") { setError("Only PDF documents are allowed."); return; }
                        setUploadingDocument(type);
                        setError("");
                        try {
                          const result = await api.uploadOnboardingDocument(employee.id, type, file);
                          setEmployee(result.employee);
                        } catch (uploadError: any) {
                          setError(uploadError.message);
                        } finally {
                          setUploadingDocument(null);
                          e.target.value = "";
                        }
                      }}
                    />
                  </label>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {editing && (
        <div style={{ position: "fixed", inset: 0, zIndex: 120, background: "rgba(0,0,0,.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
          <div style={{ width: 720, maxWidth: "100%", maxHeight: "90vh", overflowY: "auto", background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 12, padding: 24 }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 18 }}><h2>Edit Employee</h2><button onClick={() => setEditing(false)} style={{ border: 0, background: "none", cursor: "pointer" }}>Close</button></div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              {[
                ["fullName", "Full Name"], ["personalEmail", "Personal Email"], ["phoneNumber", "Mobile Number"], ["dateOfBirth", "Date of Birth"],
                ["emergencyContactName", "Emergency Contact Name"], ["emergencyContactPhone", "Emergency Contact Number"], ["department", "Department"], ["designation", "Designation"],
                ["joiningDate", "Joining Date"], ["loginEmail", "Login Email"],
              ].map(([key, label]) => (
                <div className="form-group" key={key}><label>{label}</label>
                  {key === "department" ? (
                    <select value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} style={inputStyle}>
                      {DEPARTMENT_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}
                    </select>
                  ) : key === "designation" ? (
                    <select value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} style={inputStyle}>
                      {DESIGNATION_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}
                    </select>
                  ) : (
                    <input type={key === "dateOfBirth" || key === "joiningDate" ? "date" : key === "personalEmail" || key === "loginEmail" ? "email" : "text"} value={form[key] || ""} onChange={(e) => setForm({ ...form, [key]: e.target.value })} style={inputStyle} />
                  )}
                </div>
              ))}
              <div className="form-group"><label>Department</label><select value={form.department || ""} onChange={(e) => setForm({ ...form, department: e.target.value })} style={inputStyle}><option value="">Select department</option>{DEPARTMENT_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}</select></div>
              <div className="form-group"><label>Designation</label><select value={form.designation || ""} onChange={(e) => setForm({ ...form, designation: e.target.value })} style={inputStyle}><option value="">Select designation</option>{DESIGNATION_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}</select></div>
              <div className="form-group"><label>Current Address</label><textarea value={form.currentAddress || ""} onChange={(e) => setForm({ ...form, currentAddress: e.target.value })} style={inputStyle} /></div>
              <div className="form-group"><label>Permanent Address</label><textarea value={form.permanentAddress || ""} onChange={(e) => setForm({ ...form, permanentAddress: e.target.value })} style={inputStyle} /></div>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 16 }}>
              <button onClick={() => setEditing(false)} style={{ border: "1px solid var(--border)", background: "transparent", borderRadius: 8, padding: "10px 14px", cursor: "pointer" }}>Cancel</button>
              <button onClick={save} disabled={saving} style={{ border: 0, background: "var(--accent)", color: "#fff", borderRadius: 8, padding: "10px 14px", fontWeight: 700, cursor: "pointer" }}>{saving ? "Saving..." : "Save Changes"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
