const API_BASE = "/api";

let token: string | null = localStorage.getItem("dashboard_token");

export function setToken(t: string) {
  token = t;
  localStorage.setItem("dashboard_token", t);
}

export function getToken() {
  return token;
}

export function clearToken() {
  token = null;
  localStorage.removeItem("dashboard_token");
  localStorage.removeItem("dashboard_role");
}

export function setRole(r: string) {
  localStorage.setItem("dashboard_role", r);
}

export function getRole(): string {
  return localStorage.getItem("dashboard_role") ?? "STUDENT";
}

async function fetcher<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (res.status === 401) {
    clearToken();
    window.location.reload();
    throw new Error("Unauthorized");
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || `Request failed: ${res.status}`);
  }
  return res.json();
}

// Auth
export async function login(email: string, password: string) {
  const data = await fetcher<{ token: string; user: { role: string } }>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  setToken(data.token);
  setRole(data.user.role);
  return data;
}

export async function fetchMe() {
  return fetcher<{ id: string; email: string; displayName: string | null; tier: string; role: string }>("/auth/me");
}

// Dashboard endpoints
export const api = {
  overview: () => fetcher<any>("/dashboard/overview"),
  weaknessHeatmap: (params?: Record<string, string>) =>
    fetcher<any[]>(`/dashboard/weakness-heatmap${qs(params)}`),
  forgettability: (params?: Record<string, string>) =>
    fetcher<any[]>(`/dashboard/forgettability${qs(params)}`),
  retentionRates: (params?: Record<string, string>) =>
    fetcher<any[]>(`/dashboard/retention-rates${qs(params)}`),
  recallLatency: (params?: Record<string, string>) =>
    fetcher<any[]>(`/dashboard/recall-latency${qs(params)}`),
  attemptsToMastery: (params?: Record<string, string>) =>
    fetcher<any[]>(`/dashboard/attempts-to-mastery${qs(params)}`),
  weakTopics: (params?: Record<string, string>) =>
    fetcher<any[]>(`/dashboard/weak-topics${qs(params)}`),
  cardQuality: (params?: Record<string, string>) =>
    fetcher<any[]>(`/dashboard/card-quality${qs(params)}`),
  engagement: (params?: Record<string, string>) =>
    fetcher<any>(`/dashboard/engagement${qs(params)}`),
  cohort: (params?: Record<string, string>) =>
    fetcher<any>(`/dashboard/cohort${qs(params)}`),

  // Content governance
  contentDecks: () => fetcher<any[]>("/content/decks"),
  createContentDeck: (body: { title: string; description?: string; creatorId?: string; targetCardCount?: number; deadline?: string }) =>
    fetcher<any>("/content/decks", { method: "POST", body: JSON.stringify(body) }),
  submitDeck: (deckId: string) =>
    fetcher<any>(`/content/decks/${deckId}/submit`, { method: "POST" }),
  approveDeck: (deckId: string) =>
    fetcher<any>(`/content/decks/${deckId}/approve`, { method: "POST" }),
  rejectDeck: (deckId: string, reason: string) =>
    fetcher<any>(`/content/decks/${deckId}/reject`, { method: "POST", body: JSON.stringify({ reason }) }),
  publishDeck: (deckId: string) =>
    fetcher<any>(`/content/decks/${deckId}/publish`, { method: "POST" }),
  assignDeck: (deckId: string, body: { creatorId: string; targetCardCount?: number; deadline?: string }) =>
    fetcher<any>(`/content/decks/${deckId}/assign`, { method: "POST", body: JSON.stringify(body) }),
  contentDeckCards: (deckId: string) => fetcher<any[]>(`/content/decks/${deckId}/cards`),
  approveCard: (cardId: string) =>
    fetcher<any>(`/content/cards/${cardId}/approve`, { method: "POST" }),
  rejectCard: (cardId: string, rejectionTag: string, rejectionNote?: string) =>
    fetcher<any>(`/content/cards/${cardId}/reject`, { method: "POST", body: JSON.stringify({ rejectionTag, rejectionNote }) }),
  reviewQueue: () => fetcher<any[]>("/content/queue"),
  creators: () => fetcher<any[]>("/content/creators"),

  // Admin
  adminUsers: () => fetcher<any[]>("/admin/users"),
  setUserRole: (userId: string, role: string) =>
    fetcher<any>(`/admin/users/${userId}/role`, { method: "PUT", body: JSON.stringify({ role }) }),
};

function qs(params?: Record<string, string>) {
  if (!params) return "";
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v) sp.set(k, v);
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}
