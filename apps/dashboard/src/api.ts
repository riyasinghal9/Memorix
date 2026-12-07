import type { CardCategory, CardType, CardTypeData, ChallengeTag, DifficultyTag, EducatorTrack, ExamRelevanceTag, MemoryBehaviorTag, PyqExam, PyqMonth, SopFieldIssue, SopSettings } from "@flashcards/shared";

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

  // Educator Tracks
  educators: () => fetcher<EducatorTrack[]>("/content/educators"),
  createEducator: (body: { name: string; brandName?: string | null; stream: string; ssSubjects?: string[]; userEmail?: string | null }) =>
    fetcher<EducatorTrack>("/content/educators", { method: "POST", body: JSON.stringify(body) }),
  updateEducator: (id: string, body: { name: string; brandName?: string | null; stream: string; ssSubjects?: string[]; userEmail?: string | null }) =>
    fetcher<EducatorTrack>(`/content/educators/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  deleteEducator: (id: string) =>
    fetcher<{ ok: boolean }>(`/content/educators/${id}`, { method: "DELETE" }),

  // Content governance
  contentDecks: (params?: { educatorTrackId?: string; ssSubject?: string }) =>
    fetcher<any[]>(`/content/decks${qs(params as Record<string, string> | undefined)}`),
  sopSettings: () => fetcher<SopSettings>("/content/sop"),
  updateSopSettings: (settings: SopSettings) =>
    fetcher<SopSettings>("/content/sop", { method: "PUT", body: JSON.stringify(settings) }),
  sopAudit: () =>
    fetcher<{
      totalCards: number;
      nonCompliantCount: number;
      items: Array<{
        cardId: string;
        deckId: string;
        deckTitle: string;
        subject: string;
        cardType: CardType;
        front: string;
        issues: SopFieldIssue[];
      }>;
    }>("/content/sop/audit"),
  tags: () => fetcher<{ id: string; name: string }[]>("/tags"),
  createContentDeck: (body: { title: string; description?: string; creatorId?: string; targetCardCount?: number; deadline?: string; subjectId?: string; topicId?: string; subtopicId?: string; educatorTrackId?: string; ssSubject?: string; sequenceOrder?: number }) =>
    fetcher<any>("/content/decks", { method: "POST", body: JSON.stringify(body) }),
  renameContentDeck: (deckId: string, title: string, description?: string) =>
    fetcher<any>(`/content/decks/${deckId}`, { method: "PUT", body: JSON.stringify({ title, description }) }),
  updateContentDeck: (deckId: string, body: { title: string; description: string | null; creatorId: string | null; targetCardCount: number | null; deadline: string | null; subjectId: string | null; topicId: string | null; subtopicId: string | null }) =>
    fetcher<any>(`/content/decks/${deckId}`, { method: "PUT", body: JSON.stringify(body) }),
  deleteContentDeck: (deckId: string) =>
    fetcher<any>(`/content/decks/${deckId}`, { method: "DELETE" }),
  createContentCard: (deckId: string, body: { front?: string; back?: string; explanation?: string; difficulty?: number; difficultyTag?: DifficultyTag | string; challengeTag?: ChallengeTag | string; forgetabilityProbability?: number; isPyq?: boolean; pyqExam?: PyqExam | string; pyqOtherExam?: string; pyqMonth?: PyqMonth; pyqYear?: number; cardType?: CardType; category?: CardCategory | string; clozeText?: string; caseStem?: string; cardData?: CardTypeData; reference?: string; memoryBehaviorTag?: MemoryBehaviorTag | string; examRelevanceTags?: (ExamRelevanceTag | string)[]; tagIds?: string[]; personalNote?: string; subjectId?: string; topicId?: string; subtopicId?: string }) =>
    fetcher<any>(`/content/decks/${deckId}/cards`, { method: "POST", body: JSON.stringify(body) }),
  uploadContentCardImage: async (cardId: string, file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetch(`${API_BASE}/content/cards/${cardId}/image`, {
      method: "POST",
      headers,
      body: formData,
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.message || `Image upload failed: ${response.status}`);
    return result as { imageUrl: string };
  },
  submitDeck: (deckId: string) =>
    fetcher<any>(`/content/decks/${deckId}/submit`, { method: "POST" }),
  startReview: (deckId: string) =>
    fetcher<any>(`/content/decks/${deckId}/start-review`, { method: "POST" }),
  approveDeck: (deckId: string) =>
    fetcher<any>(`/content/decks/${deckId}/approve`, { method: "POST" }),
  sendDeckToEducator: (deckId: string) =>
    fetcher<any>(`/content/decks/${deckId}/send-to-educator`, { method: "POST" }),
  educatorApproveDeck: (deckId: string) =>
    fetcher<any>(`/content/decks/${deckId}/educator-approve`, { method: "POST" }),
  rejectDeck: (deckId: string, reason: string) =>
    fetcher<any>(`/content/decks/${deckId}/reject`, { method: "POST", body: JSON.stringify({ reason }) }),
  publishDeck: (deckId: string) =>
    fetcher<any>(`/content/decks/${deckId}/publish`, { method: "POST" }),
  assignDeck: (deckId: string, body: { creatorId: string; targetCardCount?: number; deadline?: string }) =>
    fetcher<any>(`/content/decks/${deckId}/assign`, { method: "POST", body: JSON.stringify(body) }),
  contentDeckCards: (deckId: string) => fetcher<any[]>(`/content/decks/${deckId}/cards`),
  contentDeckAuthoringContext: (deckId: string) =>
    fetcher<{
      scopeLevel: "subtopic" | "topic" | "deck";
      crossDeckPyqCards: Array<{
        isPyq: boolean;
        pyqExam: string | null;
        pyqOtherExam: string | null;
        pyqMonth: string | null;
        pyqYear: number | null;
      }>;
      scopeQuestions: Array<{
        id: string;
        front: string;
        deckId: string;
        deckTitle: string;
      }>;
    }>(`/content/decks/${deckId}/authoring-context`),
  reorderContentCards: (deckId: string, cardIds: string[]) =>
    fetcher<{ ok: boolean }>(`/content/decks/${deckId}/cards/reorder`, { method: "PUT", body: JSON.stringify({ cardIds }) }),
  updateContentCard: (cardId: string, body: { cardType?: CardType; front?: string; back?: string; explanation?: string | null; reference?: string | null; memoryBehaviorTag?: MemoryBehaviorTag | string | null; examRelevanceTags?: (ExamRelevanceTag | string)[]; personalNote?: string | null; category?: CardCategory | string; difficulty?: number; difficultyTag?: DifficultyTag | string | null; challengeTag?: ChallengeTag | string | null; forgetabilityProbability?: number; isPyq?: boolean; pyqExam?: PyqExam | string | null; pyqOtherExam?: string | null; pyqMonth?: PyqMonth | null; pyqYear?: number | null; clozeText?: string | null; caseStem?: string | null; cardData?: CardTypeData | null }) =>
    fetcher<any>(`/content/cards/${cardId}`, { method: "PUT", body: JSON.stringify(body) }),
  approveCard: (cardId: string) =>
    fetcher<any>(`/content/cards/${cardId}/approve`, { method: "POST" }),
  rejectCard: (cardId: string, rejectionTag: string, rejectionNote?: string) =>
    fetcher<any>(`/content/cards/${cardId}/reject`, { method: "POST", body: JSON.stringify({ rejectionTag, rejectionNote }) }),
  flagCard: (cardId: string, flagNote: string | null) =>
    fetcher<{ id: string; flagNote: string | null; flaggedBy: string | null; flaggedAt: string | null }>(`/content/cards/${cardId}/flag`, { method: "POST", body: JSON.stringify({ flagNote }) }),
  reviewQueue: (params?: { educatorTrackId?: string; ssSubject?: string }) =>
    fetcher<any[]>(`/content/queue${qs(params as Record<string, string> | undefined)}`),
  creators: () => fetcher<any[]>("/content/creators"),
  contentStats: () => fetcher<any>("/content/stats"),

  // Review checklist (persistent)
  getChecklist: (deckId: string) => fetcher<any>(`/content/decks/${deckId}/checklist`),
  saveChecklist: (deckId: string, body: { singleConcept: boolean; clearFraming: boolean; completeAnswer: boolean; sopMaintained: boolean; clinicallyAccurate: boolean }) =>
    fetcher<any>(`/content/decks/${deckId}/checklist`, { method: "PUT", body: JSON.stringify(body) }),

  // Duplicate detection
  checkDuplicates: (question: string) => fetcher<any[]>(`/cards/duplicates?question=${encodeURIComponent(question)}`),

  // Taxonomy
  getTaxonomy: (educatorTrackId?: string) =>
    fetcher<any[]>(`/taxonomy${educatorTrackId ? `?educatorTrackId=${encodeURIComponent(educatorTrackId)}` : ""}`),
  cloneTaxonomy: (sourceEducatorTrackId: string, targetEducatorTrackId: string) =>
    fetcher<{ ok: boolean; subjectsCreated: number; topicsCreated: number; subtopicsCreated: number }>("/taxonomy/clone", {
      method: "POST",
      body: JSON.stringify({ sourceEducatorTrackId, targetEducatorTrackId }),
    }),
  createSubject: (name: string, educatorTrackId?: string) =>
    fetcher<any>("/taxonomy/subjects", { method: "POST", body: JSON.stringify({ name, educatorTrackId }) }),
  deleteSubject: (id: string) => fetcher<any>(`/taxonomy/subjects/${id}`, { method: "DELETE" }),
  createTopic: (name: string, subjectId: string) => fetcher<any>("/taxonomy/topics", { method: "POST", body: JSON.stringify({ name, subjectId }) }),
  deleteTopic: (id: string) => fetcher<any>(`/taxonomy/topics/${id}`, { method: "DELETE" }),
  createSubtopic: (name: string, topicId: string) => fetcher<any>("/taxonomy/subtopics", { method: "POST", body: JSON.stringify({ name, topicId }) }),
  deleteSubtopic: (id: string) => fetcher<any>(`/taxonomy/subtopics/${id}`, { method: "DELETE" }),

  // Card versions
  cardVersions: (cardId: string) => fetcher<any[]>(`/cards/${cardId}/versions`),

  // Admin
  adminUsers: () => fetcher<any[]>("/admin/users"),
  adminTeam: () => fetcher<any[]>("/admin/team"),
  adminOnboarding: () => fetcher<any[]>("/admin/team/onboarding"),
  createTeamOnboarding: (body: { fullName: string; personalEmail: string; role: string }) =>
    fetcher<any>("/admin/team/onboarding", { method: "POST", body: JSON.stringify(body) }),
  directInviteTeamMember: (body: { displayName: string; email: string; role: string; educatorTrackId?: string }) =>
    fetcher<{ user: any; activationUrl: string; loginEmail: string }>("/admin/team/direct-invite", { method: "POST", body: JSON.stringify(body) }),
  setUserRole: (userId: string, role: string) =>
    fetcher<any>(`/admin/users/${userId}/role`, { method: "PUT", body: JSON.stringify({ role }) }),
  setTeamMemberStatus: (userId: string, isActive: boolean) =>
    fetcher<any>(`/admin/team/${userId}/status`, { method: "PUT", body: JSON.stringify({ isActive }) }),
  resetTeamMemberPassword: (userId: string) =>
    fetcher<{ resetUrl: string; email: string }>(`/admin/team/${userId}/reset-password`, { method: "POST" }),
  assignMemberEducatorTrack: (userId: string, educatorTrackId: string | null) =>
    fetcher<{ userId: string; educatorTracks: Array<{ id: string; name: string; brandName?: string | null; stream?: string }> }>(`/admin/team/${userId}/educator-track`, { method: "PUT", body: JSON.stringify({ educatorTrackId }) }),
  setTeamPermissions: (userId: string, permissions: Record<string, boolean>) =>
    fetcher<any>(`/admin/team/${userId}/permissions`, { method: "PUT", body: JSON.stringify(permissions) }),
  resetTeamPermissionsToDefault: (userId: string) =>
    fetcher<{ permissions: Record<string, boolean> }>(`/admin/team/${userId}/permissions/reset`, { method: "POST" }),
  updateTeamMemberProfile: (userId: string, body: { displayName: string; email: string }) =>
    fetcher<any>(`/admin/team/${userId}/profile`, { method: "PUT", body: JSON.stringify(body) }),
  updateTeamMemberCompensation: (userId: string, body: { fixedPay: number; perCardRate: number }) =>
    fetcher<{ id: string; fixedPay: number; perCardRate: number }>(`/admin/team/${userId}/compensation`, { method: "PUT", body: JSON.stringify(body) }),
  removeTeamMember: (userId: string, reassignToUserId?: string) =>
    fetcher<{ ok: boolean }>(`/admin/team/${userId}/remove`, { method: "POST", body: JSON.stringify({ reassignToUserId }) }),
  teamAuditLogs: (targetUserId?: string) =>
    fetcher<any[]>(`/admin/team/audit${targetUserId ? `?targetUserId=${encodeURIComponent(targetUserId)}` : ""}`),
  verifyOnboarding: (id: string) => fetcher<any>(`/admin/team/onboarding/${id}/verify`, { method: "POST" }),
  updateOnboarding: (id: string, body: Record<string, string>) => fetcher<any>(`/admin/team/onboarding/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  deleteOnboarding: (id: string) => fetcher<any>(`/admin/team/onboarding/${id}`, { method: "DELETE" }),
  activateOnboarding: (id: string) => fetcher<any>(`/admin/team/onboarding/${id}/activate`, { method: "POST" }),
  continueOnboarding: (id: string, body: Record<string, string>) => fetcher<any>(`/admin/team/onboarding/${id}/continue`, { method: "PUT", body: JSON.stringify(body) }),
  returnOnboarding: (id: string) => fetcher<any>(`/admin/team/onboarding/${id}/return`, { method: "POST" }),
  getOnboardingForm: (token: string) => fetch(`/api/onboarding/${token}`).then(async (response) => {
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.message || "Invitation is invalid.");
    return body;
  }),
  submitOnboardingForm: (token: string, body: Record<string, string>) => fetch(`/api/onboarding/${token}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).then(async (response) => {
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || "Could not submit details.");
    return data;
  }),
  uploadOnboardingDocument: async (id: string, documentType: string, file: File) => {
    const form = new FormData();
    form.append("document", file);
    form.append("documentType", documentType);
    const token = localStorage.getItem("dashboard_token");
    const response = await fetch(`/api/admin/team/onboarding/${id}/document`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: form,
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.message || "Document upload failed.");
    return body;
  },
  uploadOnboardingPhoto: async (token: string, file: File) => {
    const form = new FormData();
    form.append("photo", file);
    const response = await fetch(`/api/onboarding/${token}/photo`, { method: "POST", body: form });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.message || "Profile photo upload failed.");
    return body;
  },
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
