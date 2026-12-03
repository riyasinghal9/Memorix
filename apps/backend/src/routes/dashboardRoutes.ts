/**
 * Teacher Dashboard API Routes
 *
 * Provides REST endpoints for all dashboard analytics features.
 * All routes require authentication.
 */

import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  getDashboardOverview,
  getConceptWeaknessHeatmap,
  getForgettabilityIndex,
  getRetentionRates,
  getRecallLatency,
  getAttemptsToMastery,
  getWeakTopicsRanking,
  getCardQualityScores,
  getEngagementMetrics,
  getCohortComparison,
} from "../services/dashboardAnalytics.js";
import { prisma } from "../prisma.js";

const dateFilterSchema = z.object({
  deckId: z.string().optional(),
  dateFrom: z.string().optional(), // ISO date string
  dateTo: z.string().optional(),
});

function parseDateFilters(query: any) {
  const parsed = dateFilterSchema.parse(query);
  return {
    deckId: parsed.deckId,
    dateFrom: parsed.dateFrom ? new Date(parsed.dateFrom) : undefined,
    dateTo: parsed.dateTo ? new Date(parsed.dateTo) : undefined,
  };
}

export async function dashboardRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  // ── Deck list for filters ─────────────────────────────────────────
  app.get("/dashboard/decks", async () => {
    const decks = await prisma.deck.findMany({
      select: { publicId: true, title: true },
      orderBy: { title: "asc" },
    });
    return decks.map((d) => ({ id: d.publicId, title: d.title }));
  });

  // ── Page 1: Dashboard Overview ────────────────────────────────────
  app.get("/dashboard/overview", async () => {
    return getDashboardOverview();
  });

  // ── Feature 1: Concept Weakness Heatmap (Weight: 25) ─────────────
  app.get("/dashboard/weakness-heatmap", async (req) => {
    const filters = parseDateFilters(req.query);
    return getConceptWeaknessHeatmap(filters);
  });

  // ── Feature 2: Forgettability Index (Weight: 20) ─────────────────
  app.get("/dashboard/forgettability", async (req) => {
    const filters = parseDateFilters(req.query);
    return getForgettabilityIndex(filters);
  });

  // ── Feature 3: Retention Rates (Weight: 15) ──────────────────────
  app.get("/dashboard/retention-rates", async (req) => {
    const filters = parseDateFilters(req.query);
    return getRetentionRates(filters);
  });

  // ── Feature 4: Recall Latency (Weight: 10) ───────────────────────
  app.get("/dashboard/recall-latency", async (req) => {
    const filters = parseDateFilters(req.query);
    return getRecallLatency(filters);
  });

  // ── Feature 5: Attempts to Mastery (Weight: 10) ──────────────────
  app.get("/dashboard/attempts-to-mastery", async (req) => {
    const filters = parseDateFilters(req.query);
    return getAttemptsToMastery({ deckId: filters.deckId });
  });

  // ── Feature 6: Weak Topics Ranking ───────────────────────────────
  app.get("/dashboard/weak-topics", async (req) => {
    const filters = parseDateFilters(req.query);
    return getWeakTopicsRanking(filters);
  });

  // ── Feature 7: Card Quality Scores (Weight: 4) ──────────────────
  app.get("/dashboard/card-quality", async (req) => {
    const filters = parseDateFilters(req.query);
    return getCardQualityScores(filters);
  });

  // ── Feature 8: Engagement Metrics (Weight: 3) ────────────────────
  app.get("/dashboard/engagement", async (req) => {
    const filters = parseDateFilters(req.query);
    return getEngagementMetrics(filters);
  });

  // ── Feature 9: Cohort / Student Comparison (Weight: 5) ───────────
  app.get("/dashboard/cohort", async (req) => {
    const filters = parseDateFilters(req.query);
    return getCohortComparison(filters);
  });
}
