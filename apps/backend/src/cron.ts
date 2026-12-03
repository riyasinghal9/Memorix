import cron from "node-cron";
import { prisma } from "./prisma.js";
import {
  sendInactivityReminderEmail,
  sendWeeklyProgressEmail,
} from "./email.js";

const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Daily job at 09:00 — send inactivity reminder to users who haven't
 * studied in 3+ days and haven't been sent a reminder recently.
 */
async function runInactivityReminder() {
  const threeDaysAgo = new Date(Date.now() - THREE_DAYS_MS);

  // Fetch users who have at least one review but their last was 3+ days ago
  const users = await prisma.user.findMany({
    where: {
      emailVerified: true,
      emailUnsubscribed: false,
      unsubscribeToken: { not: null },
      reviewEvents: { some: {} },
    },
    select: {
      id: true,
      email: true,
      displayName: true,
      unsubscribeToken: true,
      reviewEvents: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { createdAt: true },
      },
    },
  });

  for (const user of users) {
    const lastReview = user.reviewEvents[0];
    if (!lastReview) continue;
    if (lastReview.createdAt > threeDaysAgo) continue; // Still active

    const daysSince = Math.floor(
      (Date.now() - lastReview.createdAt.getTime()) / (24 * 60 * 60 * 1000)
    );

    sendInactivityReminderEmail(
      user.email,
      user.displayName,
      daysSince,
      user.unsubscribeToken!
    ).catch(() => {});
  }
}

/**
 * Weekly job on Sunday at 10:00 — send progress summary to users
 * who studied at least once in the past 7 days.
 */
async function runWeeklyProgress() {
  const sevenDaysAgo = new Date(Date.now() - SEVEN_DAYS_MS);

  const users = await prisma.user.findMany({
    where: {
      emailVerified: true,
      emailUnsubscribed: false,
      unsubscribeToken: { not: null },
      reviewEvents: {
        some: { createdAt: { gte: sevenDaysAgo } },
      },
    },
    select: {
      id: true,
      email: true,
      displayName: true,
      streak: true,
      unsubscribeToken: true,
    },
  });

  for (const user of users) {
    // Compute per-user stats for the past 7 days
    const events = await prisma.reviewEvent.findMany({
      where: {
        userId: user.id,
        createdAt: { gte: sevenDaysAgo },
      },
      select: { grade: true },
    });

    if (events.length === 0) continue;

    const cardsReviewed = events.length;
    const correct = events.filter((e) => e.grade >= 3).length;
    const accuracy = Math.round((correct / cardsReviewed) * 100);

    sendWeeklyProgressEmail(
      user.email,
      user.displayName,
      { cardsReviewed, streak: user.streak, accuracy },
      user.unsubscribeToken!
    ).catch(() => {});
  }
}

export function startCronJobs() {
  // Run inactivity reminder every day at 09:00
  cron.schedule("0 9 * * *", () => {
    runInactivityReminder().catch(() => {});
  });

  // Run weekly progress every Sunday at 10:00
  cron.schedule("0 10 * * 0", () => {
    runWeeklyProgress().catch(() => {});
  });
}
