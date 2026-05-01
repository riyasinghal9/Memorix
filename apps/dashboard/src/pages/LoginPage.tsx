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
      {/* Left branding panel */}
      <div className="login-brand">
        <div className="login-brand-inner">
          <div className="login-logo">M</div>
          <div className="login-brand-title">Memorix</div>
          <div className="login-brand-tagline">Content Creation &amp; Governance Dashboard</div>
          <div className="login-brand-features">
            <div className="login-feature"><span className="login-feature-icon">📚</span> Create &amp; manage flashcard decks</div>
            <div className="login-feature"><span className="login-feature-icon">✅</span> Review &amp; approve content</div>
            <div className="login-feature"><span className="login-feature-icon">📊</span> Track pipeline analytics</div>
          </div>
        </div>
      </div>

      {/* Right login panel */}
      <div className="login-form-panel">
        <form className="login-card" onSubmit={handleSubmit}>
          <div className="login-title">Welcome back</div>
          <div className="login-subtitle">Sign in to your dashboard</div>

          <div className="form-group">
            <label>Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
            />
          </div>

          <div className="form-group">
            <label>Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
            />
          </div>

          {error && <div className="error-text">{error}</div>}

          <button className="btn" type="submit" disabled={loading} style={{ marginTop: 16 }}>
            {loading ? "Signing in…" : "Sign In"}
          </button>
        </form>
      </div>
    </div>
  );
}
