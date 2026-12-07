import * as SecureStore from "expo-secure-store";
import Constants from "expo-constants";
import type { SopSettings } from "@flashcards/shared";

const TOKEN_KEY = "auth_token";
const REFRESH_TOKEN_KEY = "refresh_token";
export const API_BASE_URL = __DEV__
  ? "http://localhost:4000"
  : (Constants.expoConfig?.extra?.APP_BASE_URL ?? "http://localhost:4000");

export async function setToken(token: string) {
  await SecureStore.setItemAsync(TOKEN_KEY, token);
}

export async function getToken() {
  return await SecureStore.getItemAsync(TOKEN_KEY);
}

export async function clearToken() {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
  await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY).catch(() => {});
}

async function setRefreshToken(token: string) {
  await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, token);
}

async function getRefreshToken() {
  return await SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
}

/** Attempt to get a new access token using the stored refresh token. */
async function tryRefresh(): Promise<boolean> {
  const refreshToken = await getRefreshToken();
  if (!refreshToken) return false;
  try {
    const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "bypass-tunnel-reminder": "true" },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) return false;
    const text = await res.text();
    let data: any = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = null; }
    if (data?.token) {
      await setToken(data.token);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

async function request(path: string, init?: RequestInit, _retry = true): Promise<any> {
  const token = await getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "bypass-tunnel-reminder": "true",
    ...(init?.headers as any),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, { ...init, headers });
  } catch {
    throw new Error("Cannot connect to server. Check your connection.");
  }

  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }

  // Auto-refresh on 401
  if (res.status === 401 && _retry) {
    const refreshed = await tryRefresh();
    if (refreshed) {
      return request(path, init, false);
    } else {
      await clearToken();
      throw new Error("Session expired. Please log in again.");
    }
  }

  if (!res.ok) throw new Error(data?.message ?? `HTTP ${res.status}`);
  return data;
}

export const api = {
  register: async (email: string, password: string, displayName?: string) => {
    const data = await request("/auth/register", {
      method: "POST",
      body: JSON.stringify({ email, password, displayName }),
    });
    if (data?.refreshToken) await setRefreshToken(data.refreshToken);
    return data;
  },
  login: async (email: string, password: string) => {
    const data = await request("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    if (data?.refreshToken) await setRefreshToken(data.refreshToken);
    return data;
  },
  logout: async () => {
    const refreshToken = await getRefreshToken();
    try {
      await request("/auth/logout", {
        method: "POST",
        body: JSON.stringify({ refreshToken: refreshToken ?? undefined }),
      }, false);
    } catch { /* ignore network errors on logout */ }
    await clearToken();
  },
  forgotPassword: (email: string) =>
    request("/auth/forgot-password", { method: "POST", body: JSON.stringify({ email }) }),
  resetPassword: (token: string, newPassword: string) =>
    request("/auth/reset-password", { method: "POST", body: JSON.stringify({ token, newPassword }) }),

  // 2FA OTP verification (called after login when requiresOtp is true)
  verifyOtp: (sessionToken: string, otp: string) =>
    request("/auth/verify-otp", { method: "POST", body: JSON.stringify({ sessionToken, otp }) }),
  resendOtp: (sessionToken: string) =>
    request("/auth/resend-otp", { method: "POST", body: JSON.stringify({ sessionToken }) }),

  // Phone number / 2FA management (from Settings)
  requestPhoneOtp: (phoneNumber: string) =>
    request("/users/phone", { method: "POST", body: JSON.stringify({ phoneNumber }) }),
  confirmPhone: (sessionToken: string, otp: string, phoneNumber: string) =>
    request("/users/phone", { method: "PUT", body: JSON.stringify({ sessionToken, otp, phoneNumber }) }),
  removePhone: () =>
    request("/users/phone", { method: "DELETE" }),

  deleteAccount: () =>
    request("/users/me", { method: "DELETE" }),
  me: () => request("/auth/me"),
  myDecks: () => request("/decks/mine"),
  getDeck: (deckId: string) => request(`/decks/${deckId}`),
  catalogDecks: () => request("/decks/catalog"),
  createDeck: (title: string, description?: string) =>
    request("/decks", { method: "POST", body: JSON.stringify({ title, description }) }),
  updateDeck: (deckId: string, title?: string, description?: string) =>
    request(`/decks/${deckId}`, { method: "PUT", body: JSON.stringify({ ...(title && { title }), ...(description !== undefined && { description }) }) }),
  deleteDeck: (deckId: string) =>
    request(`/decks/${deckId}`, { method: "DELETE" }),
  cloneDeck: (deckId: string) =>
    request(`/decks/${deckId}/clone`, { method: "POST" }),
  deckCards: (deckId: string) => request(`/decks/${deckId}/cards`),
  sopSettings: (): Promise<SopSettings> => request("/content/sop"),
  addCard: (deckId: string, front: string, back: string, category: "factual" | "conceptual" = "factual") =>
    request("/cards", { method: "POST", body: JSON.stringify({ deckId, front, back, category }) }),
  addClozeCard: (deckId: string, clozeText: string, back: string, category: "factual" | "conceptual" = "factual") =>
    request("/cards", { method: "POST", body: JSON.stringify({ deckId, front: clozeText.replace(/\[[^\[\]]+\]/, "[...]").replace(/\{\{blank\}\}/g, "[...]"), back, cardType: "cloze", clozeText, category }) }),
  updateCard: (cardId: string, data: { front?: string; back?: string; category?: "factual" | "conceptual"; personalNote?: string | null }) =>
    request(`/cards/${cardId}`, { method: "PUT", body: JSON.stringify(data) }),
  deleteCard: (cardId: string) =>
    request(`/cards/${cardId}`, { method: "DELETE" }),
  getCardVersions: (cardId: string) =>
    request(`/cards/${cardId}/versions`),
  searchCards: (q: string, deckId?: string) =>
    request(`/cards/search?q=${encodeURIComponent(q)}${deckId ? `&deckId=${deckId}` : ""}`),
  reviewQueue: (deckId?: string, limit?: number, urgency?: "high" | "moderate" | "low") =>
    request("/reviews/queue", { method: "POST", body: JSON.stringify({ deckId, limit, urgency }) }),
  grade: (cardId: string, grade: number, responseTimeMs?: number, sessionId?: string) =>
    request("/reviews/grade", { method: "POST", body: JSON.stringify({ cardId, grade, responseTimeMs, sessionId }) }),
  undoGrade: (cardId: string) =>
    request("/reviews/undo", { method: "POST", body: JSON.stringify({ cardId }) }),
  sessionSummary: (sessionId: string) =>
    request("/reviews/session-summary", { method: "POST", body: JSON.stringify({ sessionId }) }),

  // Progress
  getProgress: (cardId: string) =>
    request(`/progress/${cardId}`),

  // Sharing
  getSharedUsers: (deckId: string) =>
    request(`/decks/${deckId}/shared-users`),
  shareDeck: (deckId: string, email: string) =>
    request(`/decks/${deckId}/share`, { method: "POST", body: JSON.stringify({ email }) }),

  // User stats and streak data
  getUserStats: () =>
    request("/users/stats"),
  getStreak: () =>
    request("/users/streak"),

  // User profile & preferences
  getUserProfile: () =>
    request("/users/profile"),
  updatePreferences: (prefs: { displayName?: string; preferredLearningTime?: string | null; preferredReviewMode?: string | null; theme?: string }) =>
    request("/users/preferences", { method: "PUT", body: JSON.stringify(prefs) }),
  changePassword: (currentPassword: string, newPassword: string) =>
    request("/users/password", { method: "PUT", body: JSON.stringify({ currentPassword, newPassword }) }),

  // Deck-specific memory stats
  getDeckStats: (deckId: string) =>
    request(`/decks/${deckId}/stats`),

  // Tags
  getTags: () => request("/tags"),
  createTag: (name: string) =>
    request("/tags", { method: "POST", body: JSON.stringify({ name }) }),
  getCardTags: (cardId: string) => request(`/cards/${cardId}/tags`),
  addCardTag: (cardId: string, tagName: string) =>
    request(`/cards/${cardId}/tags`, { method: "POST", body: JSON.stringify({ tagName }) }),
  removeCardTag: (cardId: string, tagId: string) =>
    request(`/cards/${cardId}/tags/${tagId}`, { method: "DELETE" }),
  getDeckTags: (deckId: string) => request(`/decks/${deckId}/tags`),
  addDeckTag: (deckId: string, tagName: string) =>
    request(`/decks/${deckId}/tags`, { method: "POST", body: JSON.stringify({ tagName }) }),
  removeDeckTag: (deckId: string, tagId: string) =>
    request(`/decks/${deckId}/tags/${tagId}`, { method: "DELETE" }),

  // Comments
  getDeckComments: (deckId: string) => request(`/decks/${deckId}/comments`),
  addDeckComment: (deckId: string, content: string) =>
    request(`/decks/${deckId}/comments`, { method: "POST", body: JSON.stringify({ content }) }),
  deleteComment: (commentId: string) =>
    request(`/comments/${commentId}`, { method: "DELETE" }),

  // Achievements
  getAchievements: () => request("/achievements"),
  checkAchievements: () =>
    request("/achievements/check", { method: "POST" }),

  // Bookmarks
  bookmarkCard:   (cardId: string) => request(`/bookmarks/${cardId}`, { method: "POST" }),
  unbookmarkCard: (cardId: string) => request(`/bookmarks/${cardId}`, { method: "DELETE" }),
  getBookmarks:   ()               => request("/bookmarks"),

  // Upload image for card
  uploadCardImage: async (cardId: string, uri: string, filename: string) => {
    const token = await getToken();
    const formData = new FormData();

    formData.append("file", {
      uri,
      type: "image/jpeg",
      name: filename,
    } as any);

    const res = await fetch(`${API_BASE_URL}/cards/${cardId}/upload-image`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "bypass-tunnel-reminder": "true",
      },
      body: formData,
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
    return data;
  },

  // Upload audio for card
  uploadCardAudio: async (cardId: string, uri: string, filename: string) => {
    const token = await getToken();
    const formData = new FormData();

    formData.append("file", {
      uri,
      type: "audio/mp4",
      name: filename,
    } as any);

    const res = await fetch(`${API_BASE_URL}/cards/${cardId}/upload-audio`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "bypass-tunnel-reminder": "true",
      },
      body: formData,
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
    return data;
  },
};
