import { useEffect, useState } from "react";
import { api } from "../api";

export function EmployeeOnboardingPage({ token }: { token: string }) {
  const [record, setRecord] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [form, setForm] = useState({
    dateOfBirth: "",
    profilePhotoUrl: "",
    phoneNumber: "",
    currentAddress: "",
    permanentAddress: "",
    emergencyContactName: "",
    emergencyContactPhone: "",
    panNumber: "",
    aadhaarNumber: "",
    bankAccountHolderName: "",
    bankAccountNumber: "",
    confirmBankAccountNumber: "",
    ifscCode: "",
    bankName: "",
  });

  useEffect(() => {
    api.getOnboardingForm(token)
      .then(setRecord)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [token]);

  async function submit() {
    if (!form.panNumber.trim()) return setError("PAN Number is required.");
    if (!form.aadhaarNumber.trim()) return setError("Aadhaar Number is required.");
    if (!form.bankAccountHolderName.trim()) return setError("Bank account holder name is required.");
    if (!form.bankAccountNumber.trim()) return setError("Bank account number is required.");
    if (form.bankAccountNumber !== form.confirmBankAccountNumber) return setError("Bank account numbers do not match.");
    if (!form.ifscCode.trim()) return setError("IFSC code is required.");
    if (!form.bankName.trim()) return setError("Bank name is required.");

    setSubmitting(true);
    setError("");
    try {
      await api.submitOnboardingForm(token, form);
      setSubmitted(true);
    } catch (e: any) {
      setError(e.message || "Submission failed. Please check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const inputStyle: React.CSSProperties = { width: "100%", padding: "11px 13px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--bg)", color: "var(--text)", fontSize: 14 };

  if (loading) return <div style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>Loading onboarding form...</div>;
  if (error && !record) return <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", color: "var(--red)" }}>{error}</div>;

  if (submitted) {
    const summary = Object.entries(form)
      .filter(([key, value]) => value && !["profilePhotoUrl", "panNumber", "aadhaarNumber", "bankAccountNumber", "confirmBankAccountNumber", "ifscCode", "bankName", "bankAccountHolderName"].includes(key))
      .map(([key, value]) => `${key.replace(/([A-Z])/g, " $1")}: ${value}`)
      .join("\n") + "\nPayroll and bank details: Submitted securely to HR";
    return (
      <div style={{ minHeight: "100vh", background: "var(--bg)", display: "grid", placeItems: "center", padding: 20 }}>
        <div className="card" style={{ maxWidth: 620, width: "100%" }}>
          <h1 style={{ fontSize: 24, marginBottom: 8 }}>Details Submitted</h1>
          <p style={{ color: "var(--text-secondary)", marginBottom: 18 }}>Thank you. Your information has been sent to the Memorix HR team for verification.</p>
          <pre style={{ whiteSpace: "pre-wrap", background: "var(--bg)", border: "1px solid var(--border)", borderRadius: 8, padding: 14, fontFamily: "inherit", fontSize: 13 }}>{summary}</pre>
          <button onClick={() => navigator.clipboard?.writeText(summary)} style={{ marginTop: 14, background: "var(--accent)", color: "#fff", border: 0, borderRadius: 8, padding: "10px 14px", fontWeight: 700 }}>Copy My Responses</button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: "100vh", background: "var(--bg)", padding: "40px 20px" }}>
      <div className="card" style={{ maxWidth: 720, margin: "0 auto" }}>
        <h1 style={{ fontSize: 24, marginBottom: 4 }}>Memorix Team Onboarding</h1>
        <p style={{ color: "var(--text-secondary)", marginBottom: 20 }}>For <b>{record?.fullName}</b> · Employee ID <b>{record?.employeeId}</b></p>
        {error && <div style={{ marginBottom: 14, color: "var(--red)" }}>{error}</div>}

        <h2 style={{ fontSize: 16, marginBottom: 12 }}>Personal & Contact Details</h2>
        <div className="form-group"><label>Full Name</label><input value={record?.fullName || ""} disabled style={inputStyle} /></div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <div className="form-group"><label>Personal Email</label><input value={record?.personalEmail || ""} disabled style={inputStyle} /></div>
          <div className="form-group"><label>Date of Birth *</label><input type="date" value={form.dateOfBirth} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} style={inputStyle} /></div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <div className="form-group"><label>Mobile Number *</label><input value={form.phoneNumber} onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })} style={inputStyle} /></div>
          <div className="form-group">
            <label>Profile Photograph</label>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                if (file.size > 5 * 1024 * 1024) {
                  setError("Profile photograph must be smaller than 5 MB.");
                  return;
                }
                setError("");
                api.uploadOnboardingPhoto(token, file)
                  .then((result) => setForm((current) => ({ ...current, profilePhotoUrl: result.profilePhotoUrl })))
                  .catch((uploadError) => setError(uploadError.message));
              }}
              style={inputStyle}
            />
          </div>
        </div>
        <div className="form-group"><label>Current Address *</label><textarea value={form.currentAddress} onChange={(e) => setForm({ ...form, currentAddress: e.target.value })} style={{ ...inputStyle, minHeight: 70 }} /></div>
        <div className="form-group"><label>Permanent Address *</label><textarea value={form.permanentAddress} onChange={(e) => setForm({ ...form, permanentAddress: e.target.value })} style={{ ...inputStyle, minHeight: 70 }} /></div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <div className="form-group"><label>Emergency Contact Name</label><input value={form.emergencyContactName} onChange={(e) => setForm({ ...form, emergencyContactName: e.target.value })} style={inputStyle} /></div>
          <div className="form-group"><label>Emergency Contact Number</label><input value={form.emergencyContactPhone} onChange={(e) => setForm({ ...form, emergencyContactPhone: e.target.value })} style={inputStyle} /></div>
        </div>

        <h2 style={{ fontSize: 16, marginBottom: 12, marginTop: 8 }}>Identity, Compliance & Payroll</h2>
        <div style={{ padding: 12, borderRadius: 8, background: "rgba(245,158,11,.08)", color: "var(--yellow)", fontSize: 12, marginBottom: 12 }}>This information is submitted securely to authorised HR/Admin personnel only.</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <div className="form-group"><label>PAN Number *</label><input value={form.panNumber} onChange={(e) => setForm({ ...form, panNumber: e.target.value.toUpperCase() })} style={inputStyle} /></div>
          <div className="form-group"><label>Aadhaar Number *</label><input type="password" value={form.aadhaarNumber} onChange={(e) => setForm({ ...form, aadhaarNumber: e.target.value.replace(/[^0-9]/g, "").slice(0, 12) })} style={inputStyle} /></div>
          <div className="form-group"><label>Bank Account Holder Name *</label><input value={form.bankAccountHolderName} onChange={(e) => setForm({ ...form, bankAccountHolderName: e.target.value })} style={inputStyle} /></div>
          <div className="form-group"><label>Bank Name *</label><input value={form.bankName} onChange={(e) => setForm({ ...form, bankName: e.target.value })} style={inputStyle} /></div>
          <div className="form-group"><label>Bank Account Number *</label><input type="password" value={form.bankAccountNumber} onChange={(e) => setForm({ ...form, bankAccountNumber: e.target.value.replace(/[^0-9]/g, "") })} style={inputStyle} /></div>
          <div className="form-group"><label>Confirm Bank Account Number *</label><input type="password" value={form.confirmBankAccountNumber} onChange={(e) => setForm({ ...form, confirmBankAccountNumber: e.target.value.replace(/[^0-9]/g, "") })} style={inputStyle} /></div>
          <div className="form-group"><label>IFSC Code *</label><input value={form.ifscCode} onChange={(e) => setForm({ ...form, ifscCode: e.target.value.toUpperCase() })} style={inputStyle} /></div>
        </div>

        <button
          onClick={submit}
          disabled={submitting || !form.dateOfBirth || !form.phoneNumber || !form.currentAddress || !form.permanentAddress}
          style={{ width: "100%", background: "var(--accent)", color: "#fff", border: 0, borderRadius: 8, padding: "12px", fontWeight: 700 }}
        >
          {submitting ? "Submitting..." : "Submit My Details for HR Review"}
        </button>
      </div>
    </div>
  );
}
