import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../prisma.js";
import { generatePublicId } from "../utils/publicId.js";

/** Generates a unique deck publicId, retrying up to 5 times on collision. */
async function uniqueDeckPublicId(): Promise<string> {
  for (let i = 0; i < 5; i++) {
    const id = generatePublicId();
    const exists = await prisma.deck.findUnique({ where: { publicId: id } });
    if (!exists) return id;
  }
  return generatePublicId(8);
}

const createDeckSchema = z.object({
  title: z.string().min(1),
  description: z.string().optional(),
});

const updateDeckSchema = z.object({
  title: z.string().min(1).optional(),
  description: z.string().optional(),
});

export async function deckRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  app.get("/me", async (req) => {
    const userId = (req.user as any).sub as string;
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, displayName: true, tier: true },
    });
    return user;
  });

  app.get("/decks/catalog", async (req) => {
    const userId = (req.user as any).sub as string;
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { tier: true } });
    const tier = user?.tier ?? "FREE";

    const tierOrder = { FREE: 0, STARTER: 1, PRO: 2 } as const;
    const allowed = Object.entries(tierOrder)
      .filter(([, v]) => v <= tierOrder[tier as keyof typeof tierOrder])
      .map(([k]) => k);

    const decks = await prisma.deck.findMany({
      where: { isPublicCatalog: true, tierRequired: { in: allowed as any } },
      include: { _count: { select: { cards: true } } },
      orderBy: { updatedAt: "desc" },
    });

    return decks.map((deck) => ({
      ...deck,
      id: deck.publicId,
      cardCount: deck._count.cards,
      _count: undefined,
    }));
  });

  app.get("/decks/mine", async (req) => {
    const userId = (req.user as any).sub as string;
    const decks = await prisma.deck.findMany({
      where: { ownerUserId: userId },
      include: { _count: { select: { cards: true } } },
      orderBy: { updatedAt: "desc" },
    });

    return decks.map((deck) => ({
      ...deck,
      id: deck.publicId,
      cardCount: deck._count.cards,
      _count: undefined,
    }));
  });

  // Get a single deck by ID
  app.get<{ Params: { deckId: string } }>("/decks/:deckId", async (req, reply) => {
    const { deckId } = req.params;
    const deck = await prisma.deck.findFirst({
      where: { publicId: deckId },
      include: { _count: { select: { cards: true } } },
    });
    if (!deck) return reply.status(404).send({ message: "Deck not found." });
    return { ...deck, id: deck.publicId, cardCount: deck._count.cards, _count: undefined };
  });

  app.post("/decks", async (req) => {
    const userId = (req.user as any).sub as string;
    const body = createDeckSchema.parse(req.body);
    const deck = await prisma.deck.create({
      data: {
        publicId: await uniqueDeckPublicId(),
        title: body.title,
        description: body.description ?? null,
        ownerUserId: userId,
        isPublicCatalog: false,
        tierRequired: "FREE",
      },
    });

    return { ...deck, id: deck.publicId, cardCount: 0 };
  });

  // Update a deck
  app.put<{ Params: { deckId: string } }>("/decks/:deckId", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const { deckId } = req.params;
    const body = updateDeckSchema.parse(req.body);

    const deck = await prisma.deck.findFirst({
      where: { publicId: deckId },
    });

    if (!deck) {
      return reply.status(404).send({ message: "Deck not found." });
    }

    if (deck.ownerUserId !== userId) {
      return reply.status(403).send({ message: "You can only edit your own decks." });
    }

    const updated = await prisma.deck.update({
      where: { id: deck.id },
      data: {
        ...(body.title && { title: body.title }),
        ...(body.description !== undefined && { description: body.description || null }),
      },
      include: { _count: { select: { cards: true } } },
    });

    return {
      ...updated,
      id: updated.publicId,
      cardCount: updated._count.cards,
      _count: undefined,
    };
  });

  // Delete a deck (owner only)
  app.delete<{ Params: { deckId: string } }>("/decks/:deckId", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const { deckId } = req.params;

    const deck = await prisma.deck.findFirst({ where: { publicId: deckId } });
    if (!deck) return reply.status(404).send({ message: "Deck not found" });
    if (deck.ownerUserId !== userId)
      return reply.status(403).send({ message: "You can only delete your own decks" });

    // Delete in order: sharing records, comments, then deck (cards cascade)
    await prisma.deckSharedWith.deleteMany({ where: { deckId: deck.id } });
    await prisma.comment.deleteMany({ where: { deckId: deck.id } });
    await prisma.deck.delete({ where: { id: deck.id } });

    return { ok: true };
  });

  // Clone a catalog deck to the user's personal collection
  app.post<{ Params: { deckId: string } }>("/decks/:deckId/clone", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const { deckId } = req.params;

    // Find the source deck by publicId
    const sourceDeck = await prisma.deck.findFirst({
      where: { publicId: deckId },
      include: { cards: true },
    });

    if (!sourceDeck) {
      return reply.status(404).send({ message: "Deck not found." });
    }

    // Check if user already cloned this deck (by matching title + owner)
    const existing = await prisma.deck.findFirst({
      where: { ownerUserId: userId, title: sourceDeck.title },
    });
    if (existing) {
      return reply.status(409).send({ message: "You already have this deck." });
    }

    // Clone the deck
    const newDeck = await prisma.deck.create({
      data: {
        publicId: await uniqueDeckPublicId(),
        title: sourceDeck.title,
        description: sourceDeck.description,
        ownerUserId: userId,
        isPublicCatalog: false,
        tierRequired: "FREE",
      },
    });

    // Clone all cards
    if (sourceDeck.cards.length > 0) {
      await prisma.card.createMany({
        data: sourceDeck.cards.map((card) => ({
          deckId: newDeck.id,
          front: card.front,
          back: card.back,
          cardType: card.cardType,
          clozeText: card.clozeText,
          caseStem: card.caseStem,
          cardData: card.cardData as any,
          imageUrl: card.imageUrl,
          audioUrl: card.audioUrl,
        })),
      });
    }

    const cardCount = sourceDeck.cards.length;
    return { ...newDeck, id: newDeck.publicId, cardCount };
  });

  // Get deck memory stats for memory graph
  app.get<{ Params: { deckId: string } }>("/decks/:deckId/stats", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const { deckId } = req.params;

    // Find the deck by publicId
    const deck = await prisma.deck.findFirst({
      where: { publicId: deckId },
      include: { cards: true },
    });

    if (!deck) {
      return reply.status(404).send({ message: "Deck not found." });
    }

    // Check access: owner, public catalog, or shared
    const isOwner = deck.ownerUserId === userId;
    const isPublic = deck.isPublicCatalog;
    let isSharedWith = false;
    if (!isOwner && !isPublic) {
      const shared = await prisma.deckSharedWith.findFirst({
        where: { deckId: deck.id, userId },
      });
      isSharedWith = !!shared;
    }
    if (!isOwner && !isPublic && !isSharedWith) {
      return reply.status(403).send({ message: "Access denied." });
    }

    // Get card IDs for this deck
    const cardIds = deck.cards.map((c) => c.id);

    // Get progress data for all cards in deck
    const cardProgress = await prisma.cardProgress.findMany({
      where: {
        userId,
        cardId: { in: cardIds },
      },
      include: {
        card: { select: { publicId: true, front: true } },
      },
    });

    const totalCards = deck.cards.length;
    const reviewedCards = cardProgress.length;
    const newCards = totalCards - reviewedCards;

    // Calculate card status distribution
    let learning = 0;
    let reviewing = 0;
    let mastered = 0;

    cardProgress.forEach((p) => {
      if (p.intervalDays >= 21 && p.consecutiveCorrect >= 3) {
        mastered++;
      } else if (p.intervalDays >= 7) {
        reviewing++;
      } else {
        learning++;
      }
    });

    // Calculate average recall probability
    const avgRecallProbability =
      reviewedCards > 0
        ? Math.round(
            (cardProgress.reduce((sum, p) => sum + p.recallProbability, 0) /
              reviewedCards) *
              100
          )
        : 100; // No cards reviewed = assume 100%

    // Calculate memory health score for this deck
    const masteryRate = reviewedCards > 0 ? (mastered / reviewedCards) * 100 : 0;
    const learningRate =
      reviewedCards > 0 ? ((mastered + reviewing) / reviewedCards) * 100 : 0;
    const memoryHealthScore = Math.round(masteryRate * 0.6 + learningRate * 0.4);

    // Volatile cards in this deck
    let highPriority = 0;
    let moderatePriority = 0;
    let lowPriority = 0;

    const volatileCards: Array<{
      cardId: string;
      front: string;
      volatilityScore: number;
      priority: "high" | "moderate" | "low";
      recallProbability: number;
      forgettingFrequency: number;
    }> = [];

    cardProgress.forEach((p) => {
      const recallFactor = 1 - p.recallProbability;
      const forgettingFactor = Math.min(p.forgettingFrequency / 5, 1);
      const examFactor = p.examRepeatProbability;
      const volatilityScore =
        recallFactor * 0.4 + forgettingFactor * 0.3 + examFactor * 0.3;

      let priority: "high" | "moderate" | "low" | null = null;

      if (
        p.forgettingFrequency >= 3 ||
        p.recallProbability < 0.3 ||
        p.examRepeatProbability >= 0.7
      ) {
        highPriority++;
        priority = "high";
      } else if (
        p.forgettingFrequency >= 2 ||
        p.recallProbability < 0.5 ||
        p.examRepeatProbability >= 0.55
      ) {
        moderatePriority++;
        priority = "moderate";
      } else if (
        p.forgettingFrequency >= 1 ||
        p.recallProbability < 0.6 ||
        p.examRepeatProbability >= 0.45
      ) {
        lowPriority++;
        priority = "low";
      }

      if (priority) {
        volatileCards.push({
          cardId: p.card.publicId,
          front: p.card.front,
          volatilityScore,
          priority,
          recallProbability: p.recallProbability,
          forgettingFrequency: p.forgettingFrequency,
        });
      }
    });

    // Sort volatile cards by volatility score
    volatileCards.sort((a, b) => b.volatilityScore - a.volatilityScore);

    // Expected memory decay over next 7 days
    const expectedDecay = [];
    for (let day = 0; day <= 7; day++) {
      let avgRecall = 0;
      let count = 0;
      cardProgress.forEach((p) => {
        const stability = Math.max(p.intervalDays, 1);
        const recall = Math.exp(-day / stability) * p.recallProbability;
        avgRecall += recall;
        count++;
      });
      expectedDecay.push({
        day,
        expectedRecall: count > 0 ? Math.round((avgRecall / count) * 100) : 100,
      });
    }

    // Weekly review activity for this deck (last 7 days)
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    sevenDaysAgo.setHours(0, 0, 0, 0);

    const weeklyActivity = [0, 0, 0, 0, 0, 0, 0]; // Mon to Sun
    cardProgress.forEach((p) => {
      if (p.lastReviewedAt && p.lastReviewedAt >= sevenDaysAgo) {
        const dayOfWeek = p.lastReviewedAt.getDay();
        const index = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
        weeklyActivity[index]++;
      }
    });

    return {
      totalCards,
      reviewedCards,
      newCards,
      cardStatus: {
        newCards,
        learning,
        reviewing,
        mastered,
      },
      memoryHealthScore,
      avgRecallProbability,
      volatileCards: {
        high: highPriority,
        moderate: moderatePriority,
        low: lowPriority,
      },
      topVolatileCards: volatileCards.slice(0, 10),
      expectedDecay,
      weeklyActivity,
    };
  });
}
