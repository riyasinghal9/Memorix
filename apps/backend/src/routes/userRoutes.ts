import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { randomBytes } from "crypto";
import { prisma } from "../prisma.js";
import { sendOtpSms } from "../sms.js";
import bcryptjs from "bcryptjs";

const updatePrefsSchema = z.object({
  displayName: z.string().min(1).optional(),
  preferredLearningTime: z.enum(["morning", "afternoon", "evening"]).optional().nullable(),
  preferredReviewMode: z.enum(["active recall", "multiple choice"]).optional().nullable(),
  theme: z.enum(["light", "dark"]).optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8),
});

export async function userRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  // Update user preferences / profile
  app.put("/users/preferences", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const body = updatePrefsSchema.parse(req.body);

    const user = await prisma.user.update({
      where: { id: userId },
      data: {
        ...(body.displayName !== undefined && { displayName: body.displayName }),
        ...(body.preferredLearningTime !== undefined && { preferredLearningTime: body.preferredLearningTime }),
        ...(body.preferredReviewMode !== undefined && { preferredReviewMode: body.preferredReviewMode }),
        ...(body.theme !== undefined && { theme: body.theme }),
      },
      select: {
        id: true,
        email: true,
        displayName: true,
        tier: true,
        theme: true,
        preferredLearningTime: true,
        preferredReviewMode: true,
        streak: true,
      },
    });

    return user;
  });

  // Get full user profile with preferences
  app.get("/users/profile", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        displayName: true,
        tier: true,
        theme: true,
        preferredLearningTime: true,
        preferredReviewMode: true,
        streak: true,
        createdAt: true,
        phoneNumber: true,
      },
    });
    if (!user) return reply.status(404).send({ error: "User not found" });

    // Count total decks, cards, reviews
    const deckCount = await prisma.deck.count({ where: { ownerUserId: userId } });
    const totalReviews = await prisma.cardProgress.count({ where: { userId, totalReviews: { gt: 0 } } });
    const mastered = await prisma.cardProgress.count({
      where: { userId, intervalDays: { gte: 21 }, consecutiveCorrect: { gte: 3 } },
    });

    return {
      ...user,
      phoneNumber: undefined, // never expose raw phone number
      phoneNumberMasked: user.phoneNumber ? `***${user.phoneNumber.slice(-4)}` : null,
      hasTwoFactor: user.phoneNumber !== null,
      deckCount,
      totalReviews,
      mastered,
    };
  });

  // Change password
  app.put("/users/password", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const body = changePasswordSchema.parse(req.body);

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) return reply.status(404).send({ error: "User not found" });

    // Dynamic import to avoid circular deps
    const { verifyPassword, hashPassword } = await import("../auth.js");
    const ok = await verifyPassword(body.currentPassword, user.passwordHash);
    if (!ok) return reply.status(401).send({ error: "Current password is incorrect" });

    const newHash = await hashPassword(body.newPassword);
    await prisma.user.update({ where: { id: userId }, data: { passwordHash: newHash } });

    return { ok: true, message: "Password changed successfully" };
  });

  // Get user streak data
  app.get("/users/streak", async (req, reply) => {
    const userId = (req.user as any).sub as string;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { streak: true },
    });

    if (!user) {
      return reply.status(404).send({ error: "User not found" });
    }

    // Calculate streak based on recent activity
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const sevenDaysAgo = new Date(today);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    // Get days with activity in the last 7 days
    const recentProgress = await prisma.cardProgress.findMany({
      where: {
        userId,
        lastReviewedAt: {
          gte: sevenDaysAgo,
        },
      },
      select: {
        lastReviewedAt: true,
      },
    });

    // Count unique days with activity
    const activeDays = new Set<string>();
    recentProgress.forEach((p) => {
      if (p.lastReviewedAt) {
        const dateStr = p.lastReviewedAt.toISOString().split("T")[0];
        activeDays.add(dateStr);
      }
    });

    // Calculate current streak (consecutive days from today going back)
    let currentStreak = 0;
    const checkDate = new Date(today);
    
    for (let i = 0; i < 7; i++) {
      const dateStr = checkDate.toISOString().split("T")[0];
      if (activeDays.has(dateStr)) {
        currentStreak++;
        checkDate.setDate(checkDate.getDate() - 1);
      } else if (i === 0) {
        // If no activity today, check if there was activity yesterday
        checkDate.setDate(checkDate.getDate() - 1);
        const yesterdayStr = checkDate.toISOString().split("T")[0];
        if (activeDays.has(yesterdayStr)) {
          currentStreak++;
          checkDate.setDate(checkDate.getDate() - 1);
        } else {
          break;
        }
      } else {
        break;
      }
    }

    // Update user's streak in database
    await prisma.user.update({
      where: { id: userId },
      data: { streak: currentStreak },
    });

    return {
      currentStreak,
      totalDays: 7,
      activeDaysThisWeek: activeDays.size,
    };
  });

  // Delete the authenticated user's account (cascades all data)
  app.delete("/users/me", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    await prisma.user.delete({ where: { id: userId } });
    return { ok: true, message: "Account deleted" };
  });

  // Get comprehensive user stats
  app.get("/users/stats", async (req, reply) => {
    const userId = (req.user as any).sub as string;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { streak: true },
    });

    if (!user) {
      return reply.status(404).send({ error: "User not found" });
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const sevenDaysAgo = new Date(today);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const thirtyDaysAgo = new Date(today);
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    // Get today's progress
    const todayProgress = await prisma.cardProgress.findMany({
      where: {
        userId,
        lastReviewedAt: {
          gte: today,
          lt: tomorrow,
        },
      },
      select: {
        totalReviews: true,
        repetitions: true,
        consecutiveCorrect: true,
        intervalDays: true,
      },
    });

    // Count new cards reviewed today (first time reviews)
    const newCardsReviewed = todayProgress.filter(
      (p) => p.repetitions <= 1
    ).length;

    // Count mastered cards (cards with high interval)
    const oldCardsMastered = todayProgress.filter(
      (p) => p.intervalDays >= 21 && p.consecutiveCorrect >= 3
    ).length;

    // Get weekly activity from ReviewEvent (last 7 days) so re-reviewing a card doesn't erase earlier days
    const weeklyEvents = await prisma.reviewEvent.findMany({
      where: {
        userId,
        createdAt: {
          gte: sevenDaysAgo,
        },
      },
      select: {
        createdAt: true,
      },
    });

    // Calculate reviews per day for the week (Mon to Sun)
    const weeklyActivity = [0, 0, 0, 0, 0, 0, 0];
    weeklyEvents.forEach((ev) => {
      const dayOfWeek = ev.createdAt.getDay();
      const index = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
      weeklyActivity[index]++;
    });

    // Get monthly progress (cards per week for last 4 weeks)
    const monthlyProgress = await prisma.cardProgress.findMany({
      where: {
        userId,
        lastReviewedAt: {
          gte: thirtyDaysAgo,
        },
      },
      select: {
        lastReviewedAt: true,
      },
    });

    // Calculate cards per week
    const weeklyTotals = [0, 0, 0, 0];
    monthlyProgress.forEach((p) => {
      if (p.lastReviewedAt) {
        const daysAgo = Math.max(
          0,
          Math.floor(
            (today.getTime() - p.lastReviewedAt.getTime()) / (1000 * 60 * 60 * 24)
          )
        );
        const weekIndex = Math.min(3, Math.floor(daysAgo / 7));
        weeklyTotals[3 - weekIndex]++; // Reverse so week 1 is oldest
      }
    });

    // Get card status distribution
    const allProgress = await prisma.cardProgress.findMany({
      where: { userId },
      select: {
        intervalDays: true,
        repetitions: true,
        consecutiveCorrect: true,
      },
    });

    // Categorize cards
    let newCards = 0;
    let learning = 0;
    let reviewing = 0;
    let mastered = 0;

    allProgress.forEach((p) => {
      if (p.repetitions === 0) {
        newCards++;
      } else if (p.intervalDays < 7) {
        learning++;
      } else if (p.intervalDays < 21 || p.consecutiveCorrect < 3) {
        reviewing++;
      } else {
        mastered++;
      }
    });

    // Calculate full uncapped streak from all ReviewEvent + CardProgress activity dates
    const allReviewEvents = await prisma.reviewEvent.findMany({
      where: { userId },
      select: { createdAt: true },
    });
    const activeDays = new Set<string>();
    allReviewEvents.forEach((ev) => {
      activeDays.add(ev.createdAt.toISOString().split("T")[0]);
    });

    let currentStreak = 0;
    const checkDate = new Date(today);
    const todayStr = checkDate.toISOString().split("T")[0];
    if (!activeDays.has(todayStr)) {
      checkDate.setDate(checkDate.getDate() - 1);
    }
    while (activeDays.has(checkDate.toISOString().split("T")[0])) {
      currentStreak++;
      checkDate.setDate(checkDate.getDate() - 1);
    }

    // Calculate daily time spent & accuracy from actual review events
    const [todayEvents, recentSpeedEvents, unlockedAchievementsCount] = await Promise.all([
      prisma.reviewEvent.findMany({
        where: { userId, createdAt: { gte: today, lt: tomorrow } },
        select: { responseTimeMs: true, grade: true },
      }),
      prisma.reviewEvent.findMany({
        where: { userId, responseTimeMs: { not: null } },
        orderBy: { createdAt: "desc" },
        take: 50,
        select: { responseTimeMs: true },
      }),
      prisma.achievement.count({ where: { userId } }),
    ]);
    const totalMs = todayEvents.reduce((sum, e) => sum + (e.responseTimeMs ?? 10000), 0);
    const dailyTimeSpent = Math.round(totalMs / 60000); // ms → minutes
    const todayAccuracy = todayEvents.length > 0
      ? Math.round((todayEvents.filter((e) => e.grade >= 3).length / todayEvents.length) * 100)
      : null;
    const avgSecondsPerCard = recentSpeedEvents.length >= 3
      ? Math.min(60, Math.max(5, Math.round(recentSpeedEvents.reduce((s, e) => s + (e.responseTimeMs ?? 30000), 0) / recentSpeedEvents.length / 1000)))
      : 30;

    // Calculate Memory Health Score based on mastery rate and recall
    const totalCards = allProgress.length || 1;
    const masteryRate = (mastered / totalCards) * 100;
    const learningRate = ((mastered + reviewing) / totalCards) * 100;
    const memoryHealthScore = Math.round(
      (masteryRate * 0.6 + learningRate * 0.4)
    );

    // Calculate Volatile Cards based on forgetting frequency, recall probability, and exam repeat probability
    const volatileCardsData = await prisma.cardProgress.findMany({
      where: { userId },
      select: {
        id: true,
        forgettingFrequency: true,
        consecutiveCorrect: true,
        recallProbability: true,
        examRepeatProbability: true,
        intervalDays: true,
        cardId: true,
        card: {
          select: {
            publicId: true,
            front: true,
            isPyq: true,
            deck: {
              select: {
                title: true,
              },
            },
          },
        },
      },
    });

    let highPriority = 0;
    let moderatePriority = 0;
    let lowPriority = 0;

    // Calculate volatility score for each card (higher = more volatile)
    // Cards that are stable (good recall, no lapses, low exam pressure) are NOT volatile.
    const cardsWithVolatility: Array<{
      cardId: string;
      front: string;
      deckTitle: string;
      volatilityScore: number;
      priority: 'high' | 'moderate' | 'low';
      recallProbability: number;
      forgettingFrequency: number;
      examRepeatProbability: number;
    }> = [];

    volatileCardsData.forEach((card) => {
      const recallFactor = 1 - card.recallProbability; // Invert: low recall = high volatility
      const forgettingFactor = Math.min(card.forgettingFrequency / 5, 1); // Normalize to 0-1
      const examFactor = card.examRepeatProbability;
      const volatilityScore = (recallFactor * 0.4) + (forgettingFactor * 0.3) + (examFactor * 0.3);

      // Determine priority — only count cards that have actual volatility signals
      let priority: 'high' | 'moderate' | 'low' | null = null;

      if (
        card.forgettingFrequency >= 3 ||
        card.recallProbability < 0.3 ||
        card.examRepeatProbability >= 0.7
      ) {
        highPriority++;
        priority = 'high';
      } else if (
        card.forgettingFrequency >= 2 ||
        card.recallProbability < 0.5 ||
        card.examRepeatProbability >= 0.55
      ) {
        moderatePriority++;
        priority = 'moderate';
      } else if (
        card.forgettingFrequency >= 1 ||
        card.recallProbability < 0.6 ||
        card.examRepeatProbability >= 0.45
      ) {
        lowPriority++;
        priority = 'low';
      }
      // else: card is stable — decent recall (>=0.6), no lapses, low exam pressure → NOT volatile

      if (priority) {
        cardsWithVolatility.push({
          cardId: card.card.publicId,
          front: card.card.front,
          deckTitle: card.card.deck.title,
          volatilityScore,
          priority,
          recallProbability: card.recallProbability,
          forgettingFrequency: card.forgettingFrequency,
          examRepeatProbability: card.examRepeatProbability,
        });
      }
    });

    // Get top 40 most volatile cards (sorted by volatility score descending)
    const top40VolatileCards = cardsWithVolatility
      .sort((a, b) => b.volatilityScore - a.volatilityScore)
      .slice(0, 40);

    // Calculate Expected Volatility over time (for the graph)
    // Shows projected memory decay for the next 7 days
    const expectedVolatility = [];
    for (let day = 0; day <= 7; day++) {
      // Average recall probability decay over days using forgetting curve
      // R = e^(-t/S) where S is stability (based on interval)
      let avgRecall = 0;
      let count = 0;
      volatileCardsData.forEach((card) => {
        const stability = Math.max(card.intervalDays, 1);
        const recall = Math.exp(-day / stability) * card.recallProbability;
        avgRecall += recall;
        count++;
      });
      expectedVolatility.push({
        day,
        expectedRecall: count > 0 ? Math.round((avgRecall / count) * 100) : 100,
      });
    }

    // Calculate Remaining Memory (overall memory retention percentage)
    const totalRecallProbability = volatileCardsData.reduce(
      (sum, card) => sum + card.recallProbability, 
      0
    );
    const remainingMemory = volatileCardsData.length > 0 
      ? Math.round((totalRecallProbability / volatileCardsData.length) * 100)
      : 100;

    // High-yield fading PYQs / exam-critical cards
    const highYieldFadingCount = volatileCardsData.filter(
      (c: any) => (c.card?.isPyq || c.examRepeatProbability >= 0.7) && c.recallProbability < 0.6
    ).length;

    // Upcoming review forecast (tomorrow & next 3 days)
    const dayAfterTomorrow = new Date(tomorrow);
    dayAfterTomorrow.setDate(dayAfterTomorrow.getDate() + 1);
    const threeDaysLater = new Date(tomorrow);
    threeDaysLater.setDate(threeDaysLater.getDate() + 3);
    const [tomorrowDue, next3DaysDue] = await Promise.all([
      prisma.cardProgress.count({
        where: { userId, dueAt: { gte: tomorrow, lt: dayAfterTomorrow } },
      }),
      prisma.cardProgress.count({
        where: { userId, dueAt: { gte: tomorrow, lt: threeDaysLater } },
      }),
    ]);

    // Next closest milestone (streak or mastered cards)
    const streakTargets = [3, 7, 14, 30, 60, 100];
    const masteredTargets = [10, 25, 50, 100, 250, 500];
    const nextStreakTarget = streakTargets.find((t) => t > currentStreak) ?? 100;
    const nextMasteredTarget = masteredTargets.find((t) => t > mastered) ?? 500;
    const streakPct = currentStreak / nextStreakTarget;
    const masteredPct = mastered / nextMasteredTarget;
    const nextMilestone = streakPct >= masteredPct
      ? { label: `${nextStreakTarget}-Day Streak`, current: currentStreak, target: nextStreakTarget, unit: "days" }
      : { label: `${nextMasteredTarget} Mastered Cards`, current: mastered, target: nextMasteredTarget, unit: "cards" };

    return {
      currentStreak,
      dailyTimeSpent,
      todayReviewsCount: todayProgress.length,
      todayAccuracy,
      avgSecondsPerCard,
      newCardsReviewed,
      oldCardsMastered,
      weeklyCardsReviewed: weeklyEvents.length,
      monthlyCardsReviewed: monthlyProgress.length,
      weeklyActivity,
      monthlyProgress: weeklyTotals,
      cardStatus: {
        newCards,
        learning,
        reviewing,
        mastered,
      },
      memoryHealthScore,
      volatileCards: {
        high: highPriority,
        moderate: moderatePriority,
        low: lowPriority,
      },
      highYieldFadingCount,
      upcomingForecast: { tomorrowDue, next3DaysDue },
      nextMilestone,
      unlockedAchievementsCount,
      // New fields from reference design
      top40VolatileCards,
      expectedVolatility,
      remainingMemory,
    };
  });

  // ── 2FA Phone Number Management ─────────────────────────────
  // Step 1: request OTP to verify the new phone number
  app.post("/users/phone", { config: { rateLimit: { max: 3, timeWindow: "1 minute" } } }, async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const body = z.object({ phoneNumber: z.string().min(7) }).parse(req.body);

    // Check not already taken by another user
    const existing = await prisma.user.findFirst({
      where: { phoneNumber: body.phoneNumber, NOT: { id: userId } },
    });
    if (existing) return reply.code(409).send({ message: "Phone number already in use" });

    const otp = String(Math.floor(100000 + Math.random() * 900000));
    const otpHash = await bcryptjs.hash(otp, 10);
    const sessionToken = randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    await prisma.otpToken.create({
      data: { userId, otpHash, sessionToken, expiresAt },
    });

    sendOtpSms(body.phoneNumber, otp).catch(() => {});
    return { ok: true, sessionToken, pendingPhone: body.phoneNumber };
  });

  // Step 2: confirm OTP and save phone number
  app.put("/users/phone", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const body = z.object({
      sessionToken: z.string().min(1),
      otp: z.string().length(6),
      phoneNumber: z.string().min(7),
    }).parse(req.body);

    const record = await prisma.otpToken.findUnique({ where: { sessionToken: body.sessionToken } });
    if (!record || record.used || record.expiresAt < new Date() || record.userId !== userId) {
      return reply.code(400).send({ message: "Invalid or expired session" });
    }
    if (record.attempts >= 5) {
      await prisma.otpToken.update({ where: { id: record.id }, data: { used: true } });
      return reply.code(400).send({ message: "Too many incorrect attempts" });
    }
    const isValid = await bcryptjs.compare(body.otp, record.otpHash);
    if (!isValid) {
      await prisma.otpToken.update({ where: { id: record.id }, data: { attempts: { increment: 1 } } });
      return reply.code(401).send({ message: "Incorrect code" });
    }

    await prisma.$transaction([
      prisma.otpToken.update({ where: { id: record.id }, data: { used: true } }),
      prisma.user.update({ where: { id: userId }, data: { phoneNumber: body.phoneNumber } }),
    ]);

    return { ok: true, message: "Phone number saved. 2FA is now enabled." };
  });

  // Remove phone number and disable 2FA
  app.delete("/users/phone", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    await prisma.user.update({ where: { id: userId }, data: { phoneNumber: null } });
    return { ok: true, message: "2FA disabled" };
  });
}
