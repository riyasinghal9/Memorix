-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_CardProgress" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "cardId" TEXT NOT NULL,
    "easeFactor" REAL NOT NULL DEFAULT 2.5,
    "intervalDays" INTEGER NOT NULL DEFAULT 0,
    "repetitions" INTEGER NOT NULL DEFAULT 0,
    "dueAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastReviewedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "difficulty" REAL NOT NULL DEFAULT 0.3,
    "lapseCount" INTEGER NOT NULL DEFAULT 0,
    "consecutiveCorrect" INTEGER NOT NULL DEFAULT 0,
    "totalReviews" INTEGER NOT NULL DEFAULT 0,
    "averageResponseTime" REAL,
    "lastGrade" INTEGER,
    "recallProbability" REAL,
    "forgettingFrequency" INTEGER NOT NULL DEFAULT 0,
    "examRepeatProbability" REAL,
    CONSTRAINT "CardProgress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "CardProgress_cardId_fkey" FOREIGN KEY ("cardId") REFERENCES "Card" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_CardProgress" ("averageResponseTime", "cardId", "consecutiveCorrect", "createdAt", "difficulty", "dueAt", "easeFactor", "id", "intervalDays", "lapseCount", "lastGrade", "lastReviewedAt", "repetitions", "totalReviews", "updatedAt", "userId") SELECT "averageResponseTime", "cardId", "consecutiveCorrect", "createdAt", "difficulty", "dueAt", "easeFactor", "id", "intervalDays", "lapseCount", "lastGrade", "lastReviewedAt", "repetitions", "totalReviews", "updatedAt", "userId" FROM "CardProgress";
DROP TABLE "CardProgress";
ALTER TABLE "new_CardProgress" RENAME TO "CardProgress";
CREATE INDEX "CardProgress_userId_dueAt_idx" ON "CardProgress"("userId", "dueAt");
CREATE UNIQUE INDEX "CardProgress_userId_cardId_key" ON "CardProgress"("userId", "cardId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
