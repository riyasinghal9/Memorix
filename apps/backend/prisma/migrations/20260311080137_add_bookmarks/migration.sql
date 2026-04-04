-- CreateTable
CREATE TABLE "Bookmark" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "cardId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Bookmark_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Bookmark_cardId_fkey" FOREIGN KEY ("cardId") REFERENCES "Card" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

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
    "category" TEXT NOT NULL DEFAULT 'factual',
    "clozeText" TEXT,
    "cardStatus" TEXT NOT NULL DEFAULT 'DRAFT',
    "rejectionTag" TEXT,
    "rejectionNote" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Card_deckId_fkey" FOREIGN KEY ("deckId") REFERENCES "Deck" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Card" ("audioUrl", "back", "cardType", "category", "clozeText", "createdAt", "deckId", "front", "id", "imageUrl", "publicId", "updatedAt") SELECT "audioUrl", "back", "cardType", "category", "clozeText", "createdAt", "deckId", "front", "id", "imageUrl", "publicId", "updatedAt" FROM "Card";
DROP TABLE "Card";
ALTER TABLE "new_Card" RENAME TO "Card";
CREATE UNIQUE INDEX "Card_publicId_key" ON "Card"("publicId");
CREATE INDEX "Card_deckId_idx" ON "Card"("deckId");
CREATE INDEX "Card_publicId_idx" ON "Card"("publicId");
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
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "assignedTo" TEXT,
    "targetCardCount" INTEGER,
    "deadline" DATETIME,
    "submittedAt" DATETIME,
    "reviewedAt" DATETIME,
    "reviewedBy" TEXT,
    "rejectionReason" TEXT,
    CONSTRAINT "Deck_ownerUserId_fkey" FOREIGN KEY ("ownerUserId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Deck" ("averageRecallProbability", "createdAt", "description", "id", "isPublicCatalog", "ownerUserId", "publicId", "tierRequired", "title", "totalReviews", "updatedAt") SELECT "averageRecallProbability", "createdAt", "description", "id", "isPublicCatalog", "ownerUserId", "publicId", "tierRequired", "title", "totalReviews", "updatedAt" FROM "Deck";
DROP TABLE "Deck";
ALTER TABLE "new_Deck" RENAME TO "Deck";
CREATE UNIQUE INDEX "Deck_publicId_key" ON "Deck"("publicId");
CREATE INDEX "Deck_ownerUserId_idx" ON "Deck"("ownerUserId");
CREATE INDEX "Deck_tierRequired_idx" ON "Deck"("tierRequired");
CREATE INDEX "Deck_isPublicCatalog_idx" ON "Deck"("isPublicCatalog");
CREATE INDEX "Deck_publicId_idx" ON "Deck"("publicId");
CREATE TABLE "new_User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "displayName" TEXT,
    "tier" TEXT NOT NULL DEFAULT 'FREE',
    "role" TEXT NOT NULL DEFAULT 'STUDENT',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "preferredLearningTime" TEXT,
    "preferredReviewMode" TEXT,
    "theme" TEXT NOT NULL DEFAULT 'light',
    "streak" INTEGER NOT NULL DEFAULT 0
);
INSERT INTO "new_User" ("createdAt", "displayName", "email", "id", "passwordHash", "preferredLearningTime", "preferredReviewMode", "streak", "theme", "tier", "updatedAt") SELECT "createdAt", "displayName", "email", "id", "passwordHash", "preferredLearningTime", "preferredReviewMode", "streak", "theme", "tier", "updatedAt" FROM "User";
DROP TABLE "User";
ALTER TABLE "new_User" RENAME TO "User";
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "Bookmark_userId_idx" ON "Bookmark"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Bookmark_userId_cardId_key" ON "Bookmark"("userId", "cardId");
