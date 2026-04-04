-- CreateTable
CREATE TABLE "ReviewEvent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "cardId" TEXT NOT NULL,
    "deckId" TEXT NOT NULL,
    "grade" INTEGER NOT NULL,
    "responseTimeMs" INTEGER,
    "previousGrade" INTEGER,
    "sessionId" TEXT,
    "intervalDays" INTEGER,
    "easeFactor" REAL,
    "streakCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ReviewEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ReviewEvent_cardId_fkey" FOREIGN KEY ("cardId") REFERENCES "Card" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ReviewEvent_deckId_fkey" FOREIGN KEY ("deckId") REFERENCES "Deck" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "ReviewEvent_userId_idx" ON "ReviewEvent"("userId");

-- CreateIndex
CREATE INDEX "ReviewEvent_cardId_idx" ON "ReviewEvent"("cardId");

-- CreateIndex
CREATE INDEX "ReviewEvent_deckId_idx" ON "ReviewEvent"("deckId");

-- CreateIndex
CREATE INDEX "ReviewEvent_createdAt_idx" ON "ReviewEvent"("createdAt");

-- CreateIndex
CREATE INDEX "ReviewEvent_userId_deckId_idx" ON "ReviewEvent"("userId", "deckId");

-- CreateIndex
CREATE INDEX "ReviewEvent_cardId_grade_idx" ON "ReviewEvent"("cardId", "grade");
