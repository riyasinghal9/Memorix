import { useState } from "react";
import { login } from "../api";

export function LoginPage({ onLogin }: { onLogin: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await login(email, password);
      if (data.user.role === "STUDENT") {
        setError("Dashboard access is not available for student accounts. Please use the Memorix mobile app.");
        return;
      }
      onLogin();
    } catch (err: any) {
      setError(err.message || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-container">
      <div className="login-left">
        <div className="login-bg-glow" />
        <div className="login-header">
          <div className="login-logo-mark">M</div>
          <h1 className="login-brand-name">Memorix</h1>
          <p className="login-brand-desc">Teacher Dashboard</p>
          <p className="login-brand-tagline">Empower your teaching with smart flashcards and real-time analytics.</p>
        </div>
      </div>

      <div className="login-right">
        <form className="login-card" onSubmit={handleSubmit}>
          <div className="login-title">Sign in</div>
          <div className="login-subtitle">Enter your credentials to access the dashboard</div>

          <div className="form-group">
            <label>Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className="form-group">
            <label>Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          {error && <div className="error-text">{error}</div>}

          <button className="btn" type="submit" disabled={loading}>
            {loading ? "Signing in…" : "Sign In"}
          </button>

          <div className="login-footer">
            <span className="login-roles">Admin · Content Lead · Creator</span>
          </div>
        </form>
      </div>
    </div>
  );
}
