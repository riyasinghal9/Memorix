-- AlterTable
ALTER TABLE "CardVersion" ADD COLUMN "editedBy" TEXT;

-- AlterTable
ALTER TABLE "Deck" ADD COLUMN "subjectId" TEXT;
ALTER TABLE "Deck" ADD COLUMN "subtopicId" TEXT;
ALTER TABLE "Deck" ADD COLUMN "topicId" TEXT;

-- CreateTable
CREATE TABLE "Subject" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "Topic" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    CONSTRAINT "Topic_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Subtopic" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "topicId" TEXT NOT NULL,
    CONSTRAINT "Subtopic_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "Topic" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ReviewChecklist" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "deckId" TEXT NOT NULL,
    "reviewerId" TEXT NOT NULL,
    "singleConcept" BOOLEAN NOT NULL DEFAULT false,
    "clearFraming" BOOLEAN NOT NULL DEFAULT false,
    "completeAnswer" BOOLEAN NOT NULL DEFAULT false,
    "sopMaintained" BOOLEAN NOT NULL DEFAULT false,
    "clinicallyAccurate" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" DATETIME NOT NULL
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
    "personalNote" TEXT,
    "explanation" TEXT,
    "difficulty" INTEGER NOT NULL DEFAULT 0,
    "subjectId" TEXT,
    "topicId" TEXT,
    "subtopicId" TEXT,
    "cardStatus" TEXT NOT NULL DEFAULT 'DRAFT',
    "rejectionTag" TEXT,
    "rejectionNote" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Card_deckId_fkey" FOREIGN KEY ("deckId") REFERENCES "Deck" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Card" ("audioUrl", "back", "cardStatus", "cardType", "category", "clozeText", "createdAt", "deckId", "front", "id", "imageUrl", "personalNote", "publicId", "rejectionNote", "rejectionTag", "updatedAt") SELECT "audioUrl", "back", "cardStatus", "cardType", "category", "clozeText", "createdAt", "deckId", "front", "id", "imageUrl", "personalNote", "publicId", "rejectionNote", "rejectionTag", "updatedAt" FROM "Card";
DROP TABLE "Card";
ALTER TABLE "new_Card" RENAME TO "Card";
CREATE UNIQUE INDEX "Card_publicId_key" ON "Card"("publicId");
CREATE INDEX "Card_deckId_idx" ON "Card"("deckId");
CREATE INDEX "Card_publicId_idx" ON "Card"("publicId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "Subject_name_key" ON "Subject"("name");

-- CreateIndex
CREATE INDEX "Topic_subjectId_idx" ON "Topic"("subjectId");

-- CreateIndex
CREATE UNIQUE INDEX "Topic_subjectId_name_key" ON "Topic"("subjectId", "name");

-- CreateIndex
CREATE INDEX "Subtopic_topicId_idx" ON "Subtopic"("topicId");

-- CreateIndex
CREATE UNIQUE INDEX "Subtopic_topicId_name_key" ON "Subtopic"("topicId", "name");

-- CreateIndex
CREATE INDEX "ReviewChecklist_deckId_idx" ON "ReviewChecklist"("deckId");

-- CreateIndex
CREATE UNIQUE INDEX "ReviewChecklist_deckId_reviewerId_key" ON "ReviewChecklist"("deckId", "reviewerId");
