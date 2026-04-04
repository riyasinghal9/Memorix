import { api } from "../api";
import { useFetch } from "../hooks/useFetch";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from "recharts";

const COLORS = ["#ef4444", "#f97316", "#22c55e", "#6366f1"];

export function OverviewPage() {
  const { data, loading } = useFetch(() => api.overview(), []);

  if (loading) return <div className="loading">Loading dashboard…</div>;
  if (!data) return <div className="empty-state"><h3>No data yet</h3><p>Start reviewing cards to see analytics</p></div>;

  const gradeData = data.gradeDistribution
    ? [
        { name: "Again", value: data.gradeDistribution.again, color: "#ef4444" },
        { name: "Hard", value: data.gradeDistribution.hard, color: "#f97316" },
        { name: "Good", value: data.gradeDistribution.good, color: "#22c55e" },
        { name: "Easy", value: data.gradeDistribution.easy, color: "#6366f1" },
      ]
    : [];

  return (
    <div>
      <div className="page-header">
        <h1>Dashboard Overview</h1>
        <p>High-level learning analytics across all students and decks</p>
      </div>

      {/* Stat cards */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Total Users</div>
          <div className="stat-value">{data.totalUsers}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Daily Active</div>
          <div className="stat-value">{data.engagement?.dailyActiveUsers ?? 0}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Weekly Active</div>
          <div className="stat-value">{data.engagement?.weeklyActiveUsers ?? 0}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Total Reviews</div>
          <div className="stat-value">{data.engagement?.totalReviews?.toLocaleString() ?? 0}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Reviews (24h)</div>
          <div className="stat-value">{data.engagement?.reviewsLast24h ?? 0}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Retention Rate</div>
          <div className="stat-value" style={{ color: (data.engagement?.overallRetentionRate ?? 0) >= 50 ? "var(--green)" : "var(--red)" }}>
            {data.engagement?.overallRetentionRate ?? 0}%
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Total Decks</div>
          <div className="stat-value">{data.totalDecks}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Total Cards</div>
          <div className="stat-value">{data.totalCards}</div>
        </div>
      </div>

      <div className="grid-2">
        {/* Retention Trend */}
        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Retention Trend (7 days)</div>
              <div className="card-subtitle">Daily retention rate across all students</div>
            </div>
          </div>
          {data.retentionTrend && data.retentionTrend.length > 0 ? (
            <ResponsiveContainer width="100%" height={240}>
              <LineChart data={data.retentionTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#2a2e3a" />
                <XAxis
                  dataKey="date"
                  tick={{ fill: "#9ca3af", fontSize: 11 }}
                  tickFormatter={(d: string) => d.slice(5)}
                />
                <YAxis tick={{ fill: "#9ca3af", fontSize: 11 }} domain={[0, 100]} />
                <Tooltip
                  contentStyle={{ background: "#1a1d27", border: "1px solid #2a2e3a", borderRadius: 8 }}
                  labelStyle={{ color: "#e4e6eb" }}
                />
                <Line type="monotone" dataKey="retentionRate" stroke="#22c55e" strokeWidth={2} dot={{ r: 3 }} name="Retention %" />
                <Line type="monotone" dataKey="reviews" stroke="#6366f1" strokeWidth={2} dot={{ r: 3 }} name="Reviews" />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="empty-state"><p>No review data yet</p></div>
          )}
        </div>

        {/* Grade Distribution */}
        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Grade Distribution (30 days)</div>
              <div className="card-subtitle">How students are grading their recall</div>
            </div>
          </div>
          {gradeData.some((d) => d.value > 0) ? (
            <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
              <ResponsiveContainer width="50%" height={200}>
                <PieChart>
                  <Pie data={gradeData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} innerRadius={40}>
                    {gradeData.map((d, i) => (
                      <Cell key={i} fill={COLORS[i]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ background: "#1a1d27", border: "1px solid #2a2e3a", borderRadius: 8 }} />
                </PieChart>
              </ResponsiveContainer>
              <div>
                {gradeData.map((d) => (
                  <div key={d.name} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                    <span style={{ width: 10, height: 10, borderRadius: "50%", background: d.color, flexShrink: 0 }} />
                    <span style={{ fontSize: 13 }}>{d.name}: {d.value}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="empty-state"><p>No review data yet</p></div>
          )}
        </div>
      </div>

      {/* Weakest Topics */}
      <div className="card" style={{ marginTop: 24 }}>
        <div className="card-header">
          <div>
            <div className="card-title">Weakest Topics</div>
            <div className="card-subtitle">Topics with highest weakness scores — prioritize these for teaching</div>
          </div>
        </div>
        {data.weakestTopics && data.weakestTopics.length > 0 ? (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Topic (Deck)</th>
                  <th>Weakness Score</th>
                  <th>Retention Rate</th>
                  <th>Reviews</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {data.weakestTopics.map((t: any, i: number) => (
                  <tr key={t.deckId}>
                    <td>#{i + 1}</td>
                    <td style={{ fontWeight: 500 }}>{t.deckTitle}</td>
                    <td>{t.weaknessScore}</td>
                    <td>{t.retentionRate}%</td>
                    <td>{t.totalReviews}</td>
                    <td>
                      <span className={`badge badge-${t.color}`}>
                        {t.color === "red" ? "Weak" : t.color === "yellow" ? "Moderate" : "Strong"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state"><p>No topic data yet</p></div>
        )}
      </div>
    </div>
  );
}
