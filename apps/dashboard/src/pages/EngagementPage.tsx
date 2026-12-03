import { useState } from "react";
import { api } from "../api";
import { useFetch } from "../hooks/useFetch";
import { AnalyticsFilters } from "../components/AnalyticsFilters";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";

export function EngagementPage() {
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const params: Record<string, string> = {};
  if (dateFrom) params.dateFrom = dateFrom;
  if (dateTo) params.dateTo = dateTo;
  const { data, loading } = useFetch(() => api.engagement(Object.keys(params).length ? params : undefined), [dateFrom, dateTo]);

  if (loading) return <div className="loading">Loading engagement data…</div>;
  if (!data)
    return <div className="empty-state"><h3>No engagement data</h3><p>Students need to use the app to generate engagement metrics</p></div>;

  return (
    <div>
      <div className="page-header">
        <h1>Engagement Metrics</h1>
        <p>Monitor student activity, review frequency, and platform usage</p>
      </div>

      <AnalyticsFilters deckId="" dateFrom={dateFrom} dateTo={dateTo} onDeckChange={() => {}} onDateFromChange={setDateFrom} onDateToChange={setDateTo} showDeckFilter={false} />

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Total Users</div>
          <div className="stat-value">{data.totalUsers}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Daily Active</div>
          <div className="stat-value" style={{ color: "var(--accent)" }}>{data.dailyActiveUsers}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Weekly Active</div>
          <div className="stat-value">{data.weeklyActiveUsers}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Monthly Active</div>
          <div className="stat-value">{data.monthlyActiveUsers}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Total Reviews</div>
          <div className="stat-value">{data.totalReviews?.toLocaleString()}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Reviews (24h)</div>
          <div className="stat-value">{data.reviewsLast24h}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Reviews (7d)</div>
          <div className="stat-value">{data.reviewsLast7d}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Avg Reviews/Day</div>
          <div className="stat-value">{data.avgReviewsPerDay}</div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <div className="card-title">Daily Review Activity (30 days)</div>
          </div>
          {data.dailyActivity && data.dailyActivity.length > 0 ? (
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={data.dailyActivity}>
                <defs>
                  <linearGradient id="colorReviews" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#2a2e3a" />
                <XAxis
                  dataKey="date"
                  tick={{ fill: "#9ca3af", fontSize: 10 }}
                  tickFormatter={(d: string) => d.slice(5)}
                />
                <YAxis tick={{ fill: "#9ca3af", fontSize: 11 }} />
                <Tooltip contentStyle={{ background: "#1a1d27", border: "1px solid #2a2e3a", borderRadius: 8 }} />
                <Area type="monotone" dataKey="reviews" stroke="#6366f1" fillOpacity={1} fill="url(#colorReviews)" name="Reviews" />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="empty-state"><p>No daily activity data</p></div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <div className="card-title">Grade Distribution (30 days)</div>
          </div>
          {data.gradeDistribution ? (
            <div style={{ padding: "20px 0" }}>
              {[
                { label: "Again (Failed)", value: data.gradeDistribution.again, color: "var(--red)" },
                { label: "Hard (Struggled)", value: data.gradeDistribution.hard, color: "var(--orange)" },
                { label: "Good (Correct)", value: data.gradeDistribution.good, color: "var(--green)" },
                { label: "Easy (Instant)", value: data.gradeDistribution.easy, color: "var(--blue)" },
              ].map((g) => {
                const total =
                  data.gradeDistribution.again +
                  data.gradeDistribution.hard +
                  data.gradeDistribution.good +
                  data.gradeDistribution.easy;
                const pct = total > 0 ? Math.round((g.value / total) * 100) : 0;
                return (
                  <div key={g.label} style={{ marginBottom: 16 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 6 }}>
                      <span>{g.label}</span>
                      <span style={{ color: g.color, fontWeight: 600 }}>{g.value} ({pct}%)</span>
                    </div>
                    <div className="progress-bar">
                      <div className="progress-bar-fill" style={{ width: `${pct}%`, background: g.color }} />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="empty-state"><p>No grade distribution data</p></div>
          )}
        </div>
      </div>

      <div className="card" style={{ marginTop: 24 }}>
        <div className="card-header">
          <div className="card-title">Platform Summary</div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 24, padding: "16px 0" }}>
          <div>
            <div className="stat-label">Total Cards</div>
            <div style={{ fontSize: 20, fontWeight: 600 }}>{data.totalCards}</div>
          </div>
          <div>
            <div className="stat-label">Total Decks</div>
            <div style={{ fontSize: 20, fontWeight: 600 }}>{data.totalDecks}</div>
          </div>
          <div>
            <div className="stat-label">Overall Retention</div>
            <div style={{ fontSize: 20, fontWeight: 600, color: data.overallRetentionRate >= 50 ? "var(--green)" : "var(--red)" }}>
              {data.overallRetentionRate}%
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
