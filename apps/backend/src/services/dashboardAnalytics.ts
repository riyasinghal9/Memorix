/**
 * Dashboard Analytics Service
 *
 * Computes all teacher-dashboard metrics from ReviewEvent + CardProgress data.
 * Based on the Memorix Ideas specification (9 feature areas, weighted 100 total).
 *
 * Feature                       Weight
 * ───────────────────────────────────────
 * 1. Concept Weakness Heatmap      25
 * 2. Forgettability Index          20
 * 3. Retention Rate per Concept    15
 * 4. Average Recall Latency        10
 * 5. Attempts to Mastery           10
 * 6. PYQ Weakness Correlation       8
 * 7. Cohort Comparison              5
 * 8. Card Quality Score             4
 * 9. Engagement Metrics             3
 */

import { prisma } from "../prisma.js";

// ─── Helpers ────────────────────────────────────────────────────────────────

type GradeDistribution = {
  again: number;
  hard: number;
  good: number;
  easy: number;
  total: number;
};

function gradeDistribution(grades: number[]): GradeDistribution {
  const again = grades.filter((g) => g === 1).length;
  const hard = grades.filter((g) => g === 3).length;
  const good = grades.filter((g) => g === 4).length;
  const easy = grades.filter((g) => g === 5).length;
  return { again, hard, good, easy, total: grades.length };
}

function weaknessScore(dist: GradeDistribution): number {
  if (dist.total === 0) return 0;
  const pctAgain = (dist.again / dist.total) * 100;
  const pctHard = (dist.hard / dist.total) * 100;
  return Math.round(pctAgain * 1.0 + pctHard * 0.5);
}

function retentionRate(dist: GradeDistribution): number {
  if (dist.total === 0) return 0;
  return Math.round(((dist.good + dist.easy) / dist.total) * 100);
}

function heatmapColor(score: number): "green" | "yellow" | "red" {
  if (score < 25) return "green";
  if (score < 50) return "yellow";
  return "red";
}

// ─── Feature 1: Concept Weakness Heatmap (Weight: 25) ──────────────────────

export async function getConceptWeaknessHeatmap(filters: {
  deckId?: string;
  dateFrom?: Date;
  dateTo?: Date;
}) {
  const where: any = {};
  if (filters.deckId) {
    const deck = await prisma.deck.findFirst({ where: { publicId: filters.deckId } });
    if (deck) where.deckId = deck.id;
  }
  if (filters.dateFrom) where.createdAt = { ...(where.createdAt ?? {}), gte: filters.dateFrom };
  if (filters.dateTo) where.createdAt = { ...(where.createdAt ?? {}), lte: filters.dateTo };

  const events = await prisma.reviewEvent.findMany({
    where,
    include: {
      card: { select: { id: true, publicId: true, front: true, cardType: true } },
      deck: { select: { id: true, publicId: true, title: true } },
    },
  });

  // Group by deck → card
  const deckMap = new Map<
    string,
    {
      deckId: string;
      deckPublicId: string;
      deckTitle: string;
      cards: Map<
        string,
        { cardId: string; cardPublicId: string; front: string; cardType: string; grades: number[] }
      >;
    }
  >();

  for (const e of events) {
    if (!deckMap.has(e.deck.id)) {
      deckMap.set(e.deck.id, {
        deckId: e.deck.id,
        deckPublicId: e.deck.publicId,
        deckTitle: e.deck.title,
        cards: new Map(),
      });
    }
    const deckEntry = deckMap.get(e.deck.id)!;
    if (!deckEntry.cards.has(e.card.id)) {
      deckEntry.cards.set(e.card.id, {
        cardId: e.card.id,
        cardPublicId: e.card.publicId,
        front: e.card.front,
        cardType: e.card.cardType,
        grades: [],
      });
    }
    deckEntry.cards.get(e.card.id)!.grades.push(e.grade);
  }

  const result = [];
  for (const [, deck] of deckMap) {
    const cardResults = [];
    let deckGrades: number[] = [];

    for (const [, card] of deck.cards) {
      const dist = gradeDistribution(card.grades);
      const ws = weaknessScore(dist);
      const rr = retentionRate(dist);
      deckGrades = deckGrades.concat(card.grades);

      cardResults.push({
        cardId: card.cardPublicId,
        front: card.front.substring(0, 120),
        cardType: card.cardType,
        totalReviews: dist.total,
        pctAgain: dist.total > 0 ? Math.round((dist.again / dist.total) * 100) : 0,
        pctHard: dist.total > 0 ? Math.round((dist.hard / dist.total) * 100) : 0,
        pctGood: dist.total > 0 ? Math.round((dist.good / dist.total) * 100) : 0,
        pctEasy: dist.total > 0 ? Math.round((dist.easy / dist.total) * 100) : 0,
        weaknessScore: ws,
        retentionRate: rr,
        color: heatmapColor(ws),
      });
    }

    // Sort cards by weakness score descending
    cardResults.sort((a, b) => b.weaknessScore - a.weaknessScore);

    const deckDist = gradeDistribution(deckGrades);
    result.push({
      deckId: deck.deckPublicId,
      deckTitle: deck.deckTitle,
      totalReviews: deckDist.total,
      weaknessScore: weaknessScore(deckDist),
      retentionRate: retentionRate(deckDist),
      color: heatmapColor(weaknessScore(deckDist)),
      cards: cardResults,
    });
  }

  // Sort decks by weakness score descending
  result.sort((a, b) => b.weaknessScore - a.weaknessScore);
  return result;
}

// ─── Feature 2: Forgettability Index (Weight: 20) ──────────────────────────

export async function getForgettabilityIndex(filters: {
  deckId?: string;
  dateFrom?: Date;
  dateTo?: Date;
}) {
  const where: any = {};
  if (filters.deckId) {
    const deck = await prisma.deck.findFirst({ where: { publicId: filters.deckId } });
    if (deck) where.deckId = deck.id;
  }
  if (filters.dateFrom) where.createdAt = { ...(where.createdAt ?? {}), gte: filters.dateFrom };
  if (filters.dateTo) where.createdAt = { ...(where.createdAt ?? {}), lte: filters.dateTo };

  // Find all events where previousGrade was Good(4) or Easy(5) and current grade is Again(1)
  const allEvents = await prisma.reviewEvent.findMany({
    where,
    include: {
      card: { select: { publicId: true, front: true, cardType: true } },
      deck: { select: { publicId: true, title: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  // Group by card
  const cardMap = new Map<
    string,
    {
      cardPublicId: string;
      front: string;
      cardType: string;
      deckPublicId: string;
      deckTitle: string;
      totalGoodEasy: number;
      goodToAgainTransitions: number;
    }
  >();

  for (const e of allEvents) {
    if (!cardMap.has(e.cardId)) {
      cardMap.set(e.cardId, {
        cardPublicId: e.card.publicId,
        front: e.card.front,
        cardType: e.card.cardType,
        deckPublicId: e.deck.publicId,
        deckTitle: e.deck.title,
        totalGoodEasy: 0,
        goodToAgainTransitions: 0,
      });
    }
    const entry = cardMap.get(e.cardId)!;

    if (e.grade === 4 || e.grade === 5) {
      entry.totalGoodEasy++;
    }

    // Forget event: previously Good/Easy, now Again
    if (e.grade === 1 && (e.previousGrade === 4 || e.previousGrade === 5)) {
      entry.goodToAgainTransitions++;
    }
  }

  const result = [];
  for (const [, card] of cardMap) {
    const fi =
      card.totalGoodEasy > 0
        ? Math.round((card.goodToAgainTransitions / card.totalGoodEasy) * 100)
        : 0;

    result.push({
      cardId: card.cardPublicId,
      front: card.front.substring(0, 120),
      cardType: card.cardType,
      deckId: card.deckPublicId,
      deckTitle: card.deckTitle,
      forgettabilityIndex: fi,
      forgetEvents: card.goodToAgainTransitions,
      totalGoodEasy: card.totalGoodEasy,
      severity: fi >= 50 ? "critical" : fi >= 25 ? "high" : fi >= 10 ? "moderate" : "low",
    });
  }

  result.sort((a, b) => b.forgettabilityIndex - a.forgettabilityIndex);
  return result;
}

// ─── Feature 3: Retention Rate per Concept (Weight: 15) ────────────────────

export async function getRetentionRates(filters: {
  deckId?: string;
  dateFrom?: Date;
  dateTo?: Date;
}) {
  const where: any = {};
  if (filters.deckId) {
    const deck = await prisma.deck.findFirst({ where: { publicId: filters.deckId } });
    if (deck) where.deckId = deck.id;
  }
  if (filters.dateFrom) where.createdAt = { ...(where.createdAt ?? {}), gte: filters.dateFrom };
  if (filters.dateTo) where.createdAt = { ...(where.createdAt ?? {}), lte: filters.dateTo };

  const events = await prisma.reviewEvent.findMany({
    where,
    include: {
      card: { select: { publicId: true, front: true } },
      deck: { select: { publicId: true, title: true } },
    },
  });

  // Group by deck
  const deckMap = new Map<string, { deckPublicId: string; deckTitle: string; grades: number[] }>();

  for (const e of events) {
    if (!deckMap.has(e.deckId)) {
      deckMap.set(e.deckId, {
        deckPublicId: e.deck.publicId,
        deckTitle: e.deck.title,
        grades: [],
      });
    }
    deckMap.get(e.deckId)!.grades.push(e.grade);
  }

  const result = [];
  for (const [, deck] of deckMap) {
    const dist = gradeDistribution(deck.grades);
    result.push({
      deckId: deck.deckPublicId,
      deckTitle: deck.deckTitle,
      retentionRate: retentionRate(dist),
      totalReviews: dist.total,
      pctAgain: dist.total > 0 ? Math.round((dist.again / dist.total) * 100) : 0,
      pctHard: dist.total > 0 ? Math.round((dist.hard / dist.total) * 100) : 0,
      pctGood: dist.total > 0 ? Math.round((dist.good / dist.total) * 100) : 0,
      pctEasy: dist.total > 0 ? Math.round((dist.easy / dist.total) * 100) : 0,
    });
  }

  result.sort((a, b) => a.retentionRate - b.retentionRate);
  return result;
}

// ─── Feature 4: Average Recall Latency (Weight: 10) ────────────────────────

export async function getRecallLatency(filters: {
  deckId?: string;
  dateFrom?: Date;
  dateTo?: Date;
}) {
  const where: any = { responseTimeMs: { not: null } };
  if (filters.deckId) {
    const deck = await prisma.deck.findFirst({ where: { publicId: filters.deckId } });
    if (deck) where.deckId = deck.id;
  }
  if (filters.dateFrom) where.createdAt = { ...(where.createdAt ?? {}), gte: filters.dateFrom };
  if (filters.dateTo) where.createdAt = { ...(where.createdAt ?? {}), lte: filters.dateTo };

  const events = await prisma.reviewEvent.findMany({
    where,
    include: {
      card: { select: { publicId: true, front: true, cardType: true } },
      deck: { select: { publicId: true, title: true } },
    },
  });

  // Group by card
  const cardMap = new Map<
    string,
    {
      cardPublicId: string;
      front: string;
      cardType: string;
      deckPublicId: string;
      deckTitle: string;
      latencies: number[];
    }
  >();

  for (const e of events) {
    if (e.responseTimeMs == null) continue;
    if (!cardMap.has(e.cardId)) {
      cardMap.set(e.cardId, {
        cardPublicId: e.card.publicId,
        front: e.card.front,
        cardType: e.card.cardType,
        deckPublicId: e.deck.publicId,
        deckTitle: e.deck.title,
        latencies: [],
      });
    }
    cardMap.get(e.cardId)!.latencies.push(e.responseTimeMs);
  }

  const result = [];
  for (const [, card] of cardMap) {
    const avg = Math.round(
      card.latencies.reduce((a, b) => a + b, 0) / card.latencies.length
    );
    const memoryStrength =
      avg < 1500 ? "strong" : avg < 3000 ? "moderate" : avg < 5000 ? "weak" : "very_weak";

    result.push({
      cardId: card.cardPublicId,
      front: card.front.substring(0, 120),
      cardType: card.cardType,
      deckId: card.deckPublicId,
      deckTitle: card.deckTitle,
      avgLatencyMs: avg,
      reviewCount: card.latencies.length,
      memoryStrength,
    });
  }

  result.sort((a, b) => b.avgLatencyMs - a.avgLatencyMs);
  return result;
}

// ─── Feature 5: Attempts to Mastery (Weight: 10) ───────────────────────────

export async function getAttemptsToMastery(filters: {
  deckId?: string;
}) {
  const where: any = {};
  if (filters.deckId) {
    const deck = await prisma.deck.findFirst({ where: { publicId: filters.deckId } });
    if (deck) where.card = { deckId: deck.id };
  }

  const progresses = await prisma.cardProgress.findMany({
    where,
    include: {
      card: { select: { publicId: true, front: true, cardType: true, deck: { select: { publicId: true, title: true } } } },
    },
  });

  const result = progresses.map((p) => {
    const mastered = p.intervalDays >= 21 && p.consecutiveCorrect >= 3;
    return {
      cardId: p.card.publicId,
      front: p.card.front.substring(0, 120),
      cardType: p.card.cardType,
      deckId: p.card.deck.publicId,
      deckTitle: p.card.deck.title,
      totalReviews: p.totalReviews,
      mastered,
      consecutiveCorrect: p.consecutiveCorrect,
      difficulty: mastered
        ? p.totalReviews <= 3
          ? "easy"
          : p.totalReviews <= 7
            ? "moderate"
            : "hard"
        : "not_mastered",
    };
  });

  result.sort((a, b) => b.totalReviews - a.totalReviews);
  return result;
}

// ─── Feature 6: Weak Topics Ranking ────────────────────────────────────────

export async function getWeakTopicsRanking(filters: {
  dateFrom?: Date;
  dateTo?: Date;
}) {
  const where: any = {};
  if (filters.dateFrom) where.createdAt = { ...(where.createdAt ?? {}), gte: filters.dateFrom };
  if (filters.dateTo) where.createdAt = { ...(where.createdAt ?? {}), lte: filters.dateTo };

  const events = await prisma.reviewEvent.findMany({
    where,
    include: {
      deck: { select: { publicId: true, title: true } },
    },
  });

  const deckMap = new Map<
    string,
    { deckPublicId: string; deckTitle: string; grades: number[] }
  >();

  for (const e of events) {
    if (!deckMap.has(e.deckId)) {
      deckMap.set(e.deckId, {
        deckPublicId: e.deck.publicId,
        deckTitle: e.deck.title,
        grades: [],
      });
    }
    deckMap.get(e.deckId)!.grades.push(e.grade);
  }

  const result = [];
  for (const [, deck] of deckMap) {
    const dist = gradeDistribution(deck.grades);
    result.push({
      rank: 0,
      deckId: deck.deckPublicId,
      deckTitle: deck.deckTitle,
      weaknessScore: weaknessScore(dist),
      retentionRate: retentionRate(dist),
      totalReviews: dist.total,
      color: heatmapColor(weaknessScore(dist)),
    });
  }

  result.sort((a, b) => b.weaknessScore - a.weaknessScore);
  result.forEach((r, i) => (r.rank = i + 1));
  return result;
}

// ─── Feature 7: Card Quality Score (Weight: 4) ─────────────────────────────

export async function getCardQualityScores(filters: {
  deckId?: string;
  dateFrom?: Date;
  dateTo?: Date;
}) {
  const where: any = {};
  if (filters.deckId) {
    const deck = await prisma.deck.findFirst({ where: { publicId: filters.deckId } });
    if (deck) where.deckId = deck.id;
  }
  if (filters.dateFrom) where.createdAt = { ...(where.createdAt ?? {}), gte: filters.dateFrom };
  if (filters.dateTo) where.createdAt = { ...(where.createdAt ?? {}), lte: filters.dateTo };

  const events = await prisma.reviewEvent.findMany({
    where,
    include: {
      card: { select: { publicId: true, front: true, cardType: true } },
      deck: { select: { publicId: true, title: true } },
    },
  });

  // Group by card
  const cardMap = new Map<
    string,
    {
      cardPublicId: string;
      front: string;
      cardType: string;
      deckPublicId: string;
      deckTitle: string;
      grades: number[];
      latencies: number[];
    }
  >();

  for (const e of events) {
    if (!cardMap.has(e.cardId)) {
      cardMap.set(e.cardId, {
        cardPublicId: e.card.publicId,
        front: e.card.front,
        cardType: e.card.cardType,
        deckPublicId: e.deck.publicId,
        deckTitle: e.deck.title,
        grades: [],
        latencies: [],
      });
    }
    const entry = cardMap.get(e.cardId)!;
    entry.grades.push(e.grade);
    if (e.responseTimeMs != null) entry.latencies.push(e.responseTimeMs);
  }

  const result = [];
  for (const [, card] of cardMap) {
    const dist = gradeDistribution(card.grades);
    const errorRate = dist.total > 0 ? (dist.again / dist.total) * 100 : 0;
    const avgLatency =
      card.latencies.length > 0
        ? card.latencies.reduce((a, b) => a + b, 0) / card.latencies.length
        : 0;

    // Calculate grade variance (indicates ambiguity)
    const gradeValues: number[] = card.grades.map((g) =>
      g === 1 ? 0 : g === 3 ? 0.4 : g === 4 ? 0.7 : 1.0
    );
    const mean = gradeValues.reduce((a: number, b: number) => a + b, 0) / gradeValues.length;
    const variance =
      gradeValues.reduce((sum: number, v: number) => sum + (v - mean) ** 2, 0) / gradeValues.length;

    // Quality score: lower = worse card
    // High error rate → low quality; High latency → low quality; High variance → ambiguous
    const qualityScore = Math.max(
      0,
      Math.round(
        100 -
          errorRate * 0.4 -
          Math.min(avgLatency / 100, 30) * 0.3 -
          variance * 100 * 0.3
      )
    );

    const flagged =
      (errorRate > 50 && dist.total >= 5) ||
      (variance > 0.15 && dist.total >= 5);

    result.push({
      cardId: card.cardPublicId,
      front: card.front.substring(0, 120),
      cardType: card.cardType,
      deckId: card.deckPublicId,
      deckTitle: card.deckTitle,
      qualityScore,
      errorRate: Math.round(errorRate),
      avgLatencyMs: Math.round(avgLatency),
      gradeVariance: Math.round(variance * 1000) / 1000,
      totalReviews: dist.total,
      flagged,
      flagReason: flagged
        ? errorRate > 50
          ? "high_error_rate"
          : "ambiguous_responses"
        : null,
    });
  }

  result.sort((a, b) => a.qualityScore - b.qualityScore);
  return result;
}

// ─── Feature 8: Engagement Metrics (Weight: 3) ─────────────────────────────

export async function getEngagementMetrics(filters: {
  dateFrom?: Date;
  dateTo?: Date;
}) {
  const now = new Date();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  const [totalUsers, totalEvents, last7daysEvents, last24hEvents, totalCards, totalDecks] =
    await Promise.all([
      prisma.user.count(),
      prisma.reviewEvent.count(),
      prisma.reviewEvent.count({ where: { createdAt: { gte: sevenDaysAgo } } }),
      prisma.reviewEvent.count({ where: { createdAt: { gte: oneDayAgo } } }),
      prisma.card.count(),
      prisma.deck.count(),
    ]);

  // Active users in different time windows
  const activeToday = await prisma.reviewEvent.findMany({
    where: { createdAt: { gte: oneDayAgo } },
    distinct: ["userId"],
    select: { userId: true },
  });

  const activeThisWeek = await prisma.reviewEvent.findMany({
    where: { createdAt: { gte: sevenDaysAgo } },
    distinct: ["userId"],
    select: { userId: true },
  });

  const activeThisMonth = await prisma.reviewEvent.findMany({
    where: { createdAt: { gte: thirtyDaysAgo } },
    distinct: ["userId"],
    select: { userId: true },
  });

  // Daily review counts for last 30 days
  const dailyEvents = await prisma.reviewEvent.findMany({
    where: { createdAt: { gte: thirtyDaysAgo } },
    select: { createdAt: true },
  });

  const dailyCounts = new Map<string, number>();
  for (const e of dailyEvents) {
    const day = e.createdAt.toISOString().split("T")[0];
    dailyCounts.set(day, (dailyCounts.get(day) ?? 0) + 1);
  }

  const dailyActivity = [];
  for (let d = 0; d < 30; d++) {
    const date = new Date(now.getTime() - d * 24 * 60 * 60 * 1000);
    const key = date.toISOString().split("T")[0];
    dailyActivity.unshift({ date: key, reviews: dailyCounts.get(key) ?? 0 });
  }

  // Grade distribution overall
  const allEvents = await prisma.reviewEvent.findMany({
    where: { createdAt: { gte: thirtyDaysAgo } },
    select: { grade: true },
  });
  const dist = gradeDistribution(allEvents.map((e: any) => e.grade));

  return {
    totalUsers,
    totalCards,
    totalDecks,
    totalReviews: totalEvents,
    dailyActiveUsers: activeToday.length,
    weeklyActiveUsers: activeThisWeek.length,
    monthlyActiveUsers: activeThisMonth.length,
    reviewsLast24h: last24hEvents,
    reviewsLast7d: last7daysEvents,
    avgReviewsPerDay: Math.round(last7daysEvents / 7),
    overallRetentionRate: retentionRate(dist),
    gradeDistribution: {
      again: dist.again,
      hard: dist.hard,
      good: dist.good,
      easy: dist.easy,
    },
    dailyActivity,
  };
}

// ─── Dashboard Overview (Page 1) ───────────────────────────────────────────

export async function getDashboardOverview() {
  const engagement = await getEngagementMetrics({});
  const weakTopics = await getWeakTopicsRanking({});

  // Top 5 weakest topics
  const weakestTopics = weakTopics.slice(0, 5);

  // Retention trend (last 7 days)
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const recentEvents = await prisma.reviewEvent.findMany({
    where: { createdAt: { gte: sevenDaysAgo } },
    select: { grade: true, createdAt: true },
  });

  const dailyRetention = new Map<string, number[]>();
  for (const e of recentEvents) {
    const day = e.createdAt.toISOString().split("T")[0];
    if (!dailyRetention.has(day)) dailyRetention.set(day, []);
    dailyRetention.get(day)!.push(e.grade);
  }

  const retentionTrend = [];
  for (let d = 6; d >= 0; d--) {
    const date = new Date(Date.now() - d * 24 * 60 * 60 * 1000);
    const key = date.toISOString().split("T")[0];
    const grades = dailyRetention.get(key) ?? [];
    const dist = gradeDistribution(grades);
    retentionTrend.push({ date: key, retentionRate: retentionRate(dist), reviews: dist.total });
  }

  return {
    engagement: {
      dailyActiveUsers: engagement.dailyActiveUsers,
      weeklyActiveUsers: engagement.weeklyActiveUsers,
      totalReviews: engagement.totalReviews,
      reviewsLast24h: engagement.reviewsLast24h,
      avgReviewsPerDay: engagement.avgReviewsPerDay,
      overallRetentionRate: engagement.overallRetentionRate,
    },
    weakestTopics,
    retentionTrend,
    gradeDistribution: engagement.gradeDistribution,
    totalUsers: engagement.totalUsers,
    totalCards: engagement.totalCards,
    totalDecks: engagement.totalDecks,
  };
}

// ─── Cohort Comparison (Weight: 5) ─────────────────────────────────────────

export async function getCohortComparison(filters: {
  deckId?: string;
  dateFrom?: Date;
  dateTo?: Date;
}) {
  const where: any = {};
  if (filters.deckId) {
    const deck = await prisma.deck.findFirst({ where: { publicId: filters.deckId } });
    if (deck) where.deckId = deck.id;
  }
  if (filters.dateFrom) where.createdAt = { ...(where.createdAt ?? {}), gte: filters.dateFrom };
  if (filters.dateTo) where.createdAt = { ...(where.createdAt ?? {}), lte: filters.dateTo };

  const events = await prisma.reviewEvent.findMany({
    where,
    include: {
      user: { select: { id: true, displayName: true, email: true } },
      deck: { select: { publicId: true, title: true } },
    },
  });

  // Group by user
  const userMap = new Map<
    string,
    {
      userId: string;
      displayName: string;
      grades: number[];
      latencies: number[];
      reviewCount: number;
    }
  >();

  for (const e of events) {
    if (!userMap.has(e.userId)) {
      userMap.set(e.userId, {
        userId: e.userId,
        displayName: e.user.displayName ?? e.user.email.split("@")[0],
        grades: [],
        latencies: [],
        reviewCount: 0,
      });
    }
    const entry = userMap.get(e.userId)!;
    entry.grades.push(e.grade);
    entry.reviewCount++;
    if (e.responseTimeMs != null) entry.latencies.push(e.responseTimeMs);
  }

  const students = [];
  for (const [, user] of userMap) {
    const dist = gradeDistribution(user.grades);
    const avgLatency =
      user.latencies.length > 0
        ? Math.round(user.latencies.reduce((a, b) => a + b, 0) / user.latencies.length)
        : null;

    students.push({
      userId: user.userId,
      displayName: user.displayName,
      totalReviews: user.reviewCount,
      retentionRate: retentionRate(dist),
      weaknessScore: weaknessScore(dist),
      avgLatencyMs: avgLatency,
      segment:
        retentionRate(dist) >= 70
          ? "strong"
          : retentionRate(dist) >= 40
            ? "moderate"
            : "weak",
    });
  }

  students.sort((a, b) => a.retentionRate - b.retentionRate);

  const segments = {
    strong: students.filter((s) => s.segment === "strong").length,
    moderate: students.filter((s) => s.segment === "moderate").length,
    weak: students.filter((s) => s.segment === "weak").length,
  };

  return { students, segments, totalStudents: students.length };
}
