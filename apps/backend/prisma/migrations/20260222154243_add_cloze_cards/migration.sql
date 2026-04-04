/*
  Warnings:

  - The required column `publicId` was added to the `Card` table with a prisma-level default value. This is not possible if the table is not empty. Please add this column as optional, then populate it before making it required.
  - The required column `publicId` was added to the `Deck` table with a prisma-level default value. This is not possible if the table is not empty. Please add this column as optional, then populate it before making it required.

*/
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Card" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "publicId" TEXT NOT NULL,
    "deckId" TEXT NOT NULL,
    "front" TEXT NOT NULL,
    "back" TEXT NOT NULL,
    "imageUrl" TEXT,
    "audioUrl" TEXT,
    "cardType" TEXT NOT NULL DEFAULT 'basic',
    "clozeText" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Card_deckId_fkey" FOREIGN KEY ("deckId") REFERENCES "Deck" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Card" ("audioUrl", "back", "createdAt", "deckId", "front", "id", "imageUrl", "updatedAt") SELECT "audioUrl", "back", "createdAt", "deckId", "front", "id", "imageUrl", "updatedAt" FROM "Card";
DROP TABLE "Card";
ALTER TABLE "new_Card" RENAME TO "Card";
CREATE UNIQUE INDEX "Card_publicId_key" ON "Card"("publicId");
CREATE INDEX "Card_deckId_idx" ON "Card"("deckId");
CREATE INDEX "Card_publicId_idx" ON "Card"("publicId");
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
    "difficultyTrend" REAL,
    "recommendedNextReview" DATETIME,
    "recallProbability" REAL NOT NULL DEFAULT 0.0,
    "forgettingFrequency" INTEGER NOT NULL DEFAULT 0,
    "examRepeatProbability" REAL NOT NULL DEFAULT 0.0,
    CONSTRAINT "CardProgress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "CardProgress_cardId_fkey" FOREIGN KEY ("cardId") REFERENCES "Card" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_CardProgress" ("averageResponseTime", "cardId", "consecutiveCorrect", "createdAt", "difficulty", "difficultyTrend", "dueAt", "easeFactor", "id", "intervalDays", "lapseCount", "lastGrade", "lastReviewedAt", "recommendedNextReview", "repetitions", "totalReviews", "updatedAt", "userId") SELECT "averageResponseTime", "cardId", "consecutiveCorrect", "createdAt", "difficulty", "difficultyTrend", "dueAt", "easeFactor", "id", "intervalDays", "lapseCount", "lastGrade", "lastReviewedAt", "recommendedNextReview", "repetitions", "totalReviews", "updatedAt", "userId" FROM "CardProgress";
DROP TABLE "CardProgress";
ALTER TABLE "new_CardProgress" RENAME TO "CardProgress";
CREATE INDEX "CardProgress_userId_dueAt_idx" ON "CardProgress"("userId", "dueAt");
CREATE UNIQUE INDEX "CardProgress_userId_cardId_key" ON "CardProgress"("userId", "cardId");
CREATE TABLE "new_Deck" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "publicId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "tierRequired" TEXT NOT NULL DEFAULT 'FREE',
    "isPublicCatalog" BOOLEAN NOT NULL DEFAULT false,
    "ownerUserId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "averageRecallProbability" REAL,
    "totalReviews" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "Deck_ownerUserId_fkey" FOREIGN KEY ("ownerUserId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Deck" ("averageRecallProbability", "createdAt", "description", "id", "isPublicCatalog", "ownerUserId", "tierRequired", "title", "totalReviews", "updatedAt") SELECT "averageRecallProbability", "createdAt", "description", "id", "isPublicCatalog", "ownerUserId", "tierRequired", "title", "totalReviews", "updatedAt" FROM "Deck";
DROP TABLE "Deck";
ALTER TABLE "new_Deck" RENAME TO "Deck";
CREATE UNIQUE INDEX "Deck_publicId_key" ON "Deck"("publicId");
CREATE INDEX "Deck_ownerUserId_idx" ON "Deck"("ownerUserId");
CREATE INDEX "Deck_tierRequired_idx" ON "Deck"("tierRequired");
CREATE INDEX "Deck_isPublicCatalog_idx" ON "Deck"("isPublicCatalog");
CREATE INDEX "Deck_publicId_idx" ON "Deck"("publicId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
