import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../prisma.js";
import {
  enhancedSm5Next,
  enhancedSm5Init,
  type Grade,
  type EnhancedState,
} from "../sm5.js";

const queueSchema = z.object({
  deckId: z.string().min(1).optional(),
  limit: z.number().int().min(1).max(100).optional(),
});

// Grade: 1=Again, 3=Hard, 4=Good, 5=Easy
const reviewSchema = z.object({
  cardId: z.string().min(1),
  grade: z.union([z.literal(1), z.literal(3), z.literal(4), z.literal(5)]),
  responseTimeMs: z.number().int().min(0).optional(),
  sessionId: z.string().optional(),
});

export async function reviewRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  // Due cards queue (server-of-truth for sync).
  app.post("/reviews/queue", async (req) => {
    const userId = (req.user as any).sub as string;
    const body = queueSchema.parse(req.body);
    const limit = body.limit ?? 20;

    // Cards in deck(s) user owns, catalog decks, or shared decks.
    // deckId from client is publicId if provided
    let deckFilter;
    if (body.deckId) {
      const deck = await prisma.deck.findFirst({ where: { publicId: body.deckId } });
      if (!deck) return [];
      // Verify access: owner, public, or shared
      const isOwner = deck.ownerUserId === userId;
      const isPublic = deck.isPublicCatalog;
      let isSharedWith = false;
      if (!isOwner && !isPublic) {
        const shared = await prisma.deckSharedWith.findFirst({ where: { deckId: deck.id, userId } });
        isSharedWith = !!shared;
      }
      if (!isOwner && !isPublic && !isSharedWith) return [];
      deckFilter = { id: deck.id };
    } else {
      // Get IDs of decks shared with this user
      const sharedRecords = await prisma.deckSharedWith.findMany({ where: { userId }, select: { deckId: true } });
      const sharedDeckIds = sharedRecords.map((r: { deckId: string }) => r.deckId);
      deckFilter = {
        OR: [
          { ownerUserId: userId },
          { isPublicCatalog: true },
          ...(sharedDeckIds.length > 0 ? [{ id: { in: sharedDeckIds } }] : []),
        ],
      };
    }

    const decks = await prisma.deck.findMany({ where: deckFilter, select: { id: true, publicId: true } });
    const deckIds = decks.map((d: { id: string }) => d.id);
    if (deckIds.length === 0) return [];

    const now = new Date();

    // Due progresses
    const dueProgress = await prisma.cardProgress.findMany({
      where: { userId, dueAt: { lte: now }, card: { deckId: { in: deckIds } } },
      include: { card: { include: { deck: true } } },
      orderBy: { dueAt: "asc" },
      take: limit,
    });

    if (dueProgress.length >= limit) {
      return dueProgress.map((p: any) => ({ 
        card: { ...p.card, id: p.card.publicId, deckId: p.card.deck.publicId }, 
        progress: p 
      }));
    }

    // Fill remaining with "new" cards (no progress yet)
    const remaining = limit - dueProgress.length;
    const newCards = await prisma.card.findMany({
      where: { deckId: { in: deckIds }, progress: { none: { userId } } as any },
      include: { deck: true },
      orderBy: { createdAt: "asc" },
      take: remaining,
    });

    const newItems = newCards.map((c: any) => ({ 
      card: { ...c, id: c.publicId, deckId: c.deck.publicId }, 
      progress: null 
    }));
    
    return [
      ...dueProgress.map((p: any) => ({ 
        card: { ...p.card, id: p.card.publicId, deckId: p.card.deck.publicId }, 
        progress: p 
      })), 
      ...newItems
    ];
  });

  app.post("/reviews/grade", async (req) => {
    const userId = (req.user as any).sub as string;
    const body = reviewSchema.parse(req.body);
    const grade = body.grade as Grade;

    // cardId from client is publicId, find the card by publicId
    const card = await prisma.card.findFirst({ 
      where: { publicId: body.cardId }, 
      include: { deck: true } 
    });
    if (!card) return { ok: false };

    // Allow review if user owns deck, it's public catalog, or it's shared with user.
    const isOwner = card.deck.ownerUserId === userId;
    const isPublic = card.deck.isPublicCatalog;
    let isSharedWith = false;
    if (!isOwner && !isPublic) {
      const shared = await prisma.deckSharedWith.findFirst({ where: { deckId: card.deck.id, userId } });
      isSharedWith = !!shared;
    }
    if (!isOwner && !isPublic && !isSharedWith) return { ok: false };

    // Duplicate guard: ignore if same card graded within the last 5 seconds
    const recentDuplicate = await prisma.reviewEvent.findFirst({
      where: { userId, cardId: card.id, createdAt: { gte: new Date(Date.now() - 5000) } },
    });
    if (recentDuplicate) return { ok: true, duplicate: true };

    const existing = await prisma.cardProgress.findUnique({
      where: { userId_cardId: { userId, cardId: card.id } }, // Use internal id
    });

    // Use enhanced algorithm with all new fields
    const state: EnhancedState = existing
      ? {
          easeFactor: existing.easeFactor,
          intervalDays: existing.intervalDays,
          repetitions: existing.repetitions,
          difficulty: existing.difficulty ?? 0.3,
          lapseCount: existing.lapseCount ?? 0,
          consecutiveCorrect: existing.consecutiveCorrect ?? 0,
          totalReviews: existing.totalReviews ?? 0,
          lastGrade: existing.lastGrade ?? null,
          recallProbability: existing.recallProbability ?? 0.0,
          forgettingFrequency: existing.forgettingFrequency ?? 0,
          examRepeatProbability: existing.examRepeatProbability ?? 0.5,
        }
      : enhancedSm5Init(); // Use enhanced init for new cards

    const next = enhancedSm5Next(state, grade);
    // Clamp interval to minimum 1 day to prevent negative/zero intervals
    next.intervalDays = Math.max(1, next.intervalDays);
    const dueAt = new Date(Date.now() + next.intervalDays * 24 * 60 * 60 * 1000);

    const progress = await prisma.cardProgress.upsert({
      where: { userId_cardId: { userId, cardId: card.id } }, // Use internal id
      create: {
        userId,
        cardId: card.id, // Use internal id
        easeFactor: next.easeFactor,
        intervalDays: next.intervalDays,
        repetitions: next.repetitions,
        difficulty: next.difficulty,
        lapseCount: next.lapseCount,
        consecutiveCorrect: next.consecutiveCorrect,
        totalReviews: next.totalReviews,
        lastGrade: next.lastGrade,
        dueAt,
        lastReviewedAt: new Date(),
        recallProbability: next.recallProbability,
        forgettingFrequency: next.forgettingFrequency,
        examRepeatProbability: next.examRepeatProbability,
      },
      update: {
        easeFactor: next.easeFactor,
        intervalDays: next.intervalDays,
        repetitions: next.repetitions,
        difficulty: next.difficulty,
        lapseCount: next.lapseCount,
        consecutiveCorrect: next.consecutiveCorrect,
        totalReviews: next.totalReviews,
        lastGrade: next.lastGrade,
        dueAt,
        lastReviewedAt: new Date(),
        recallProbability: next.recallProbability,
        forgettingFrequency: next.forgettingFrequency,
        examRepeatProbability: next.examRepeatProbability,
      },
    });

    // Log the review event for dashboard analytics
    await prisma.reviewEvent.create({
      data: {
        userId,
        cardId: card.id,
        deckId: card.deck.id,
        grade,
        responseTimeMs: body.responseTimeMs ?? null,
        previousGrade: existing?.lastGrade ?? null,
        sessionId: body.sessionId ?? null,
        intervalDays: existing?.intervalDays ?? 0,
        easeFactor: existing?.easeFactor ?? 2.5,
        streakCount: existing?.consecutiveCorrect ?? 0,
      },
    });

    // Update deck-level aggregate stats
    const deckProgress = await prisma.cardProgress.findMany({
      where: { userId, card: { deckId: card.deck.id } },
      select: { recallProbability: true, totalReviews: true },
    });
    const totalDeckReviews = deckProgress.reduce((s, p) => s + p.totalReviews, 0);
    const avgRecall = deckProgress.length > 0
      ? deckProgress.reduce((s, p) => s + p.recallProbability, 0) / deckProgress.length
      : 0;
    await prisma.deck.update({
      where: { id: card.deck.id },
      data: { totalReviews: totalDeckReviews, averageRecallProbability: avgRecall },
    });

    // Update CardProgress extras (averageResponseTime, difficultyTrend, recommendedNextReview)
    if (body.responseTimeMs) {
      const prevAvg = existing?.averageResponseTime ?? 0;
      const prevCount = existing?.totalReviews ?? 0;
      const newAvg = (prevAvg * prevCount + body.responseTimeMs) / (prevCount + 1);
      const prevDiff = existing?.difficulty ?? 0.3;
      const diffTrend = next.difficulty - prevDiff;
      // Recommended next review is already dueAt, but store it explicitly
      await prisma.cardProgress.update({
        where: { userId_cardId: { userId, cardId: card.id } },
        data: {
          averageResponseTime: newAvg,
          difficultyTrend: diffTrend,
          recommendedNextReview: dueAt,
        },
      });
    }

    return { ok: true, progress };
  });

  // Undo last grade — revert to previous state
  app.post("/reviews/undo", async (req) => {
    const userId = (req.user as any).sub as string;
    const body = z.object({ cardId: z.string().min(1) }).parse(req.body);

    const card = await prisma.card.findFirst({ where: { publicId: body.cardId } });
    if (!card) return { ok: false, message: "Card not found" };

    // Find the most recent review event for this card by this user
    const lastEvent = await prisma.reviewEvent.findFirst({
      where: { userId, cardId: card.id },
      orderBy: { createdAt: "desc" },
    });
    if (!lastEvent) return { ok: false, message: "No review to undo" };

    // Delete the last review event
    await prisma.reviewEvent.delete({ where: { id: lastEvent.id } });

    // Replay all remaining events from scratch to reconstruct the full correct state
    const allEvents = await prisma.reviewEvent.findMany({
      where: { userId, cardId: card.id },
      orderBy: { createdAt: "asc" },
    });

    if (allEvents.length === 0) {
      // No events left — card goes back to "new"
      await prisma.cardProgress.delete({
        where: { userId_cardId: { userId, cardId: card.id } },
      }).catch(() => {});
    } else {
      // Replay every event in order to get the exact pre-undo state (all 11 fields)
      let restored = enhancedSm5Init();
      for (const ev of allEvents) {
        restored = enhancedSm5Next(restored, ev.grade as Grade);
      }
      const lastEv = allEvents[allEvents.length - 1];
      const restoredDueAt = new Date(lastEv.createdAt.getTime() + restored.intervalDays * 24 * 60 * 60 * 1000);
      await prisma.cardProgress.update({
        where: { userId_cardId: { userId, cardId: card.id } },
        data: {
          easeFactor: restored.easeFactor,
          intervalDays: restored.intervalDays,
          repetitions: restored.repetitions,
          difficulty: restored.difficulty,
          lapseCount: restored.lapseCount,
          consecutiveCorrect: restored.consecutiveCorrect,
          totalReviews: restored.totalReviews,
          lastGrade: restored.lastGrade,
          recallProbability: restored.recallProbability,
          forgettingFrequency: restored.forgettingFrequency,
          examRepeatProbability: restored.examRepeatProbability,
          dueAt: restoredDueAt,
          lastReviewedAt: lastEv.createdAt,
        },
      });
    }

    return { ok: true, undoneGrade: lastEvent.grade };
  });

  // Session summary — stats for a study session
  app.post("/reviews/session-summary", async (req) => {
    const userId = (req.user as any).sub as string;
    const body = z.object({ sessionId: z.string().min(1) }).parse(req.body);

    const events = await prisma.reviewEvent.findMany({
      where: { userId, sessionId: body.sessionId },
      orderBy: { createdAt: "asc" },
      include: { card: { select: { publicId: true, front: true } } },
    });

    if (events.length === 0) return { totalCards: 0 };

    const totalCards = events.length;
    const grades = events.map((e) => e.grade);
    const again = grades.filter((g) => g === 1).length;
    const hard = grades.filter((g) => g === 3).length;
    const good = grades.filter((g) => g === 4).length;
    const easy = grades.filter((g) => g === 5).length;

    const responseTimes = events.map((e) => e.responseTimeMs).filter((t): t is number => t !== null);
    const avgResponseTime = responseTimes.length > 0
      ? Math.round(responseTimes.reduce((s, t) => s + t, 0) / responseTimes.length)
      : null;

    const startTime = events[0].createdAt;
    const endTime = events[events.length - 1].createdAt;
    const durationMs = endTime.getTime() - startTime.getTime();
    const durationMinutes = Math.round(durationMs / 60000);

    const accuracy = totalCards > 0 ? Math.round(((good + easy) / totalCards) * 100) : 0;

    // Cards that were graded Again (struggled)
    const struggled = events
      .filter((e) => e.grade === 1)
      .map((e) => ({ id: e.card.publicId, front: e.card.front }));

    return {
      totalCards,
      grades: { again, hard, good, easy },
      accuracy,
      avgResponseTime,
      durationMinutes,
      startTime,
      endTime,
      struggled,
    };
  });
}


