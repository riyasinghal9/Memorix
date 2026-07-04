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
    ...(options.headers as Record<string, string>),
  };
  // Only set Content-Type for requests that have a body
  if (options.body) {
    headers["Content-Type"] = "application/json";
  }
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
  dashboardDecks: () => fetcher<{ id: string; title: string }[]>("/dashboard/decks"),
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
  createContentDeck: (body: { title: string; description?: string; creatorId?: string; targetCardCount?: number; deadline?: string; subjectId?: string; topicId?: string; subtopicId?: string }) =>
    fetcher<any>("/content/decks", { method: "POST", body: JSON.stringify(body) }),
  submitDeck: (deckId: string) =>
    fetcher<any>(`/content/decks/${deckId}/submit`, { method: "POST" }),
  startReview: (deckId: string) =>
    fetcher<any>(`/content/decks/${deckId}/start-review`, { method: "POST" }),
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
  contentStats: () => fetcher<any>("/content/stats"),

  // Review checklist (persistent)
  getChecklist: (deckId: string) => fetcher<any>(`/content/decks/${deckId}/checklist`),
  saveChecklist: (deckId: string, body: { singleConcept: boolean; clearFraming: boolean; completeAnswer: boolean; sopMaintained: boolean; clinicallyAccurate: boolean }) =>
    fetcher<any>(`/content/decks/${deckId}/checklist`, { method: "PUT", body: JSON.stringify(body) }),

  // Duplicate detection
  checkDuplicates: (question: string) => fetcher<any[]>(`/cards/duplicates?question=${encodeURIComponent(question)}`),

  // Taxonomy
  getTaxonomy: () => fetcher<any[]>("/taxonomy"),
  createSubject: (name: string) => fetcher<any>("/taxonomy/subjects", { method: "POST", body: JSON.stringify({ name }) }),
  deleteSubject: (id: string) => fetcher<any>(`/taxonomy/subjects/${id}`, { method: "DELETE" }),
  createTopic: (name: string, subjectId: string) => fetcher<any>("/taxonomy/topics", { method: "POST", body: JSON.stringify({ name, subjectId }) }),
  deleteTopic: (id: string) => fetcher<any>(`/taxonomy/topics/${id}`, { method: "DELETE" }),
  createSubtopic: (name: string, topicId: string) => fetcher<any>("/taxonomy/subtopics", { method: "POST", body: JSON.stringify({ name, topicId }) }),
  deleteSubtopic: (id: string) => fetcher<any>(`/taxonomy/subtopics/${id}`, { method: "DELETE" }),

  // Card versions
  cardVersions: (cardId: string) => fetcher<any[]>(`/cards/${cardId}/versions`),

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
