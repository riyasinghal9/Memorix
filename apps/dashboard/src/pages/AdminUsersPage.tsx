import { useEffect, useState } from "react";
import { api } from "../api";

const ROLES = ["STUDENT", "CREATOR", "CONTENT_LEAD", "ADMIN"] as const;
type Role = typeof ROLES[number];

const ROLE_COLORS: Record<Role, string> = {
  STUDENT: "badge-yellow",
  CREATOR: "badge-blue",
  CONTENT_LEAD: "badge-purple",
  ADMIN: "badge-red",
};

type User = {
  id: string;
  email: string;
  displayName?: string;
  role: Role;
  createdAt: string;
};

function formatDate(d?: string) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function AdminUsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [roleFilter, setRoleFilter] = useState<Role | "ALL">("ALL");
  const [search, setSearch] = useState("");

  useEffect(() => {
    api.adminUsers()
      .then(setUsers)
      .catch(() => setError("Failed to load users. Make sure you have ADMIN role."))
      .finally(() => setLoading(false));
  }, []);

  async function handleRoleChange(userId: string, newRole: Role) {
    setSaving(userId);
    setError("");
    try {
      const updated = await api.setUserRole(userId, newRole);
      setUsers((prev) => prev.map((u) => u.id === userId ? { ...u, role: updated.role } : u));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(null);
    }
  }

  const filtered = users.filter((u) => {
    const matchRole = roleFilter === "ALL" || u.role === roleFilter;
    const matchSearch = !search ||
      u.email.toLowerCase().includes(search.toLowerCase()) ||
      (u.displayName ?? "").toLowerCase().includes(search.toLowerCase());
    return matchRole && matchSearch;
  });

  const roleCounts = ROLES.reduce((acc, r) => {
    acc[r] = users.filter((u) => u.role === r).length;
    return acc;
  }, {} as Record<Role, number>);

  return (
    <div>
      <div className="page-header">
        <h1>User Management</h1>
        <p>Assign roles to control access across the production pipeline</p>
      </div>

      {/* Role distribution */}
      <div className="stats-grid" style={{ marginBottom: 24 }}>
        <div className="stat-card">
          <div className="stat-label">Total Users</div>
          <div className="stat-value">{users.length}</div>
        </div>
        {ROLES.map((r) => (
          <div className="stat-card" key={r}>
            <div className="stat-label">{r}</div>
            <div className="stat-value" style={{ fontSize: 22 }}>{roleCounts[r]}</div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="filter-bar" style={{ marginBottom: 16 }}>
        <input
          placeholder="Search by name or email..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ minWidth: 240 }}
        />
        <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value as Role | "ALL")}>
          <option value="ALL">All Roles</option>
          {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
      </div>

      {error && (
        <div style={{ background: "rgba(239,68,68,0.1)", border: "1px solid var(--red)", borderRadius: 8, padding: "10px 14px", marginBottom: 16, color: "var(--red)", fontSize: 13 }}>
          {error}
        </div>
      )}

      {loading ? (
        <div className="loading">Loading users...</div>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <h3>No users found</h3>
        </div>
      ) : (
        <div className="card" style={{ padding: 0 }}>
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>User</th>
                  <th>Joined</th>
                  <th>Current Role</th>
                  <th>Change Role</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((user) => (
                  <tr key={user.id}>
                    <td>
                      <div style={{ fontWeight: 600, fontSize: 13 }}>{user.displayName || user.email}</div>
                      {user.displayName && (
                        <div style={{ fontSize: 11, color: "var(--text-secondary)" }}>{user.email}</div>
                      )}
                    </td>
                    <td style={{ fontSize: 12, color: "var(--text-secondary)" }}>{formatDate(user.createdAt)}</td>
                    <td>
                      <span className={`badge ${ROLE_COLORS[user.role] ?? "badge-yellow"}`}>{user.role}</span>
                    </td>
                    <td>
                      {saving === user.id ? (
                        <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>Saving...</span>
                      ) : (
                        <select
                          value={user.role}
                          onChange={(e) => handleRoleChange(user.id, e.target.value as Role)}
                          style={{
                            background: "var(--bg)", border: "1px solid var(--border)",
                            borderRadius: 6, color: "var(--text)", padding: "5px 10px",
                            fontSize: 12, cursor: "pointer",
                          }}
                        >
                          {ROLES.map((r) => (
                            <option key={r} value={r}>{r}</option>
                          ))}
                        </select>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
