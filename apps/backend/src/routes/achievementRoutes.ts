import type { FastifyInstance } from "fastify";
import { prisma } from "../prisma.js";

// Achievement definitions with criteria
const ACHIEVEMENT_DEFS = [
  { key: "first_review", title: "First Steps", description: "Complete your first card review" },
  { key: "streak_3", title: "On a Roll", description: "Maintain a 3-day study streak" },
  { key: "streak_7", title: "Week Warrior", description: "Maintain a 7-day study streak" },
  { key: "streak_30", title: "Monthly Master", description: "Maintain a 30-day study streak" },
  { key: "cards_10", title: "Getting Started", description: "Review 10 cards" },
  { key: "cards_50", title: "Half Century", description: "Review 50 cards" },
  { key: "cards_100", title: "Century Club", description: "Review 100 cards" },
  { key: "cards_500", title: "Card Shark", description: "Review 500 cards" },
  { key: "cards_1000", title: "Knowledge Machine", description: "Review 1000 cards" },
  { key: "mastered_10", title: "Brain Builder", description: "Master 10 cards" },
  { key: "mastered_50", title: "Memory Palace", description: "Master 50 cards" },
  { key: "mastered_100", title: "Scholar", description: "Master 100 cards" },
  { key: "perfect_session", title: "Perfect Session", description: "Complete a study session with all Good or Easy grades" },
  { key: "speed_demon", title: "Speed Demon", description: "Review 20 cards in under 5 minutes" },
  { key: "deck_creator", title: "Deck Creator", description: "Create your first deck" },
  { key: "social_sharer", title: "Social Learner", description: "Share a deck with another user" },
  { key: "night_owl", title: "Night Owl", description: "Study after 10 PM" },
  { key: "early_bird", title: "Early Bird", description: "Study before 7 AM" },
] as const;

export async function achievementRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  // Get all achievements for the user
  app.get("/achievements", async (req) => {
    const userId = (req.user as any).sub as string;

    const earned = await prisma.achievement.findMany({
      where: { userId },
      orderBy: { earnedAt: "desc" },
    });

    const earnedTitles = new Set(earned.map((a) => a.title));

    return {
      earned: earned.map((a) => ({
        id: a.id,
        title: a.title,
        description: a.description,
        earnedAt: a.earnedAt,
      })),
      available: ACHIEVEMENT_DEFS.filter((d) => !earnedTitles.has(d.title)).map((d) => ({
        title: d.title,
        description: d.description,
      })),
      totalEarned: earned.length,
      totalAvailable: ACHIEVEMENT_DEFS.length,
    };
  });

  // Check and award achievements (called after reviews, etc.)
  app.post("/achievements/check", async (req) => {
    const userId = (req.user as any).sub as string;
    const newlyEarned: Array<{ title: string; description: string }> = [];

    const earned = await prisma.achievement.findMany({
      where: { userId },
      select: { title: true },
    });
    const earnedTitles = new Set(earned.map((a) => a.title));

    async function award(key: string) {
      const def = ACHIEVEMENT_DEFS.find((d) => d.key === key);
      if (!def || earnedTitles.has(def.title)) return;
      await prisma.achievement.create({
        data: { userId, title: def.title, description: def.description },
      });
      newlyEarned.push({ title: def.title, description: def.description });
      earnedTitles.add(def.title);
    }

    // Count total reviews
    const totalReviews = await prisma.cardProgress.count({ where: { userId, totalReviews: { gt: 0 } } });
    if (totalReviews >= 1) await award("first_review");
    if (totalReviews >= 10) await award("cards_10");
    if (totalReviews >= 50) await award("cards_50");
    if (totalReviews >= 100) await award("cards_100");
    if (totalReviews >= 500) await award("cards_500");
    if (totalReviews >= 1000) await award("cards_1000");

    // Count mastered cards
    const mastered = await prisma.cardProgress.count({
      where: { userId, intervalDays: { gte: 21 }, consecutiveCorrect: { gte: 3 } },
    });
    if (mastered >= 10) await award("mastered_10");
    if (mastered >= 50) await award("mastered_50");
    if (mastered >= 100) await award("mastered_100");

    // Check streak
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const thirtyDaysAgo = new Date(today);
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const recentProgress = await prisma.cardProgress.findMany({
      where: { userId, lastReviewedAt: { gte: thirtyDaysAgo } },
      select: { lastReviewedAt: true },
    });

    const activeDays = new Set<string>();
    recentProgress.forEach((p) => {
      if (p.lastReviewedAt) activeDays.add(p.lastReviewedAt.toISOString().split("T")[0]);
    });

    let streak = 0;
    const checkDate = new Date(today);
    for (let i = 0; i < 30; i++) {
      const dateStr = checkDate.toISOString().split("T")[0];
      if (activeDays.has(dateStr)) {
        streak++;
        checkDate.setDate(checkDate.getDate() - 1);
      } else if (i === 0) {
        checkDate.setDate(checkDate.getDate() - 1);
        continue;
      } else {
        break;
      }
    }

    if (streak >= 3) await award("streak_3");
    if (streak >= 7) await award("streak_7");
    if (streak >= 30) await award("streak_30");

    // Check deck creation
    const deckCount = await prisma.deck.count({ where: { ownerUserId: userId } });
    if (deckCount >= 1) await award("deck_creator");

    // Check sharing
    const sharedCount = await prisma.deckSharedWith.count({
      where: { deck: { ownerUserId: userId } },
    });
    if (sharedCount >= 1) await award("social_sharer");

    // Check time-based achievements
    const now = new Date();
    const hour = now.getHours();
    if (hour >= 22 || hour < 4) await award("night_owl");
    if (hour >= 4 && hour < 7) await award("early_bird");

    return { newlyEarned, totalEarned: earnedTitles.size };
  });
}
