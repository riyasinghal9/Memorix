import { useState } from "react";

export function SetPasswordPage({ token }: { token: string }) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [saving, setSaving] = useState(false);

  async function submit() {
    if (password.length < 8) return setError("Password must be at least 8 characters.");
    if (password !== confirmPassword) return setError("Passwords do not match.");
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword: password }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.message || "Could not set password.");
      setSuccess(true);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={{ minHeight: "100vh", background: "var(--bg)", display: "grid", placeItems: "center", padding: 20 }}>
      <div className="card" style={{ width: 460, maxWidth: "100%" }}>
        {success ? (
          <>
            <h1 style={{ fontSize: 22, marginBottom: 8 }}>Password Set</h1>
            <p style={{ color: "var(--text-secondary)" }}>Your Memorix account password is ready. You can now sign in to the appropriate portal.</p>
          </>
        ) : (
          <>
            <h1 style={{ fontSize: 22, marginBottom: 6 }}>Set Your Password</h1>
            <p style={{ color: "var(--text-secondary)", marginBottom: 18, fontSize: 13 }}>Choose a strong password for your Memorix account.</p>
            {error && <div style={{ color: "var(--red)", marginBottom: 12, fontSize: 13 }}>{error}</div>}
            <div className="form-group"><label>New Password</label><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} style={{ width: "100%" }} /></div>
            <div className="form-group"><label>Confirm Password</label><input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} style={{ width: "100%" }} /></div>
            <button onClick={submit} disabled={saving || !password || !confirmPassword} style={{ width: "100%", background: "var(--accent)", color: "#fff", border: 0, borderRadius: 8, padding: "12px", fontWeight: 700 }}>{saving ? "Saving..." : "Set Password"}</button>
          </>
        )}
      </div>
    </div>
  );
}
