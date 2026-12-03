-- AlterTable
ALTER TABLE "CardVersion" ADD COLUMN "editedBy" TEXT;

-- AlterTable
ALTER TABLE "Deck" ADD COLUMN "subjectId" TEXT;
ALTER TABLE "Deck" ADD COLUMN "subtopicId" TEXT;
ALTER TABLE "Deck" ADD COLUMN "topicId" TEXT;

-- AlterTable: Add new columns to Card
ALTER TABLE "Card" ADD COLUMN "explanation" TEXT;
ALTER TABLE "Card" ADD COLUMN "difficulty" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Card" ADD COLUMN "subjectId" TEXT;
ALTER TABLE "Card" ADD COLUMN "topicId" TEXT;
ALTER TABLE "Card" ADD COLUMN "subtopicId" TEXT;

-- CreateTable
CREATE TABLE "Subject" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    CONSTRAINT "Subject_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Topic" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    CONSTRAINT "Topic_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Topic_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Subtopic" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "topicId" TEXT NOT NULL,
    CONSTRAINT "Subtopic_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Subtopic_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "Topic" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ReviewChecklist" (
    "id" TEXT NOT NULL,
    "deckId" TEXT NOT NULL,
    "reviewerId" TEXT NOT NULL,
    "singleConcept" BOOLEAN NOT NULL DEFAULT false,
    "clearFraming" BOOLEAN NOT NULL DEFAULT false,
    "completeAnswer" BOOLEAN NOT NULL DEFAULT false,
    "sopMaintained" BOOLEAN NOT NULL DEFAULT false,
    "clinicallyAccurate" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ReviewChecklist_pkey" PRIMARY KEY ("id")
);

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
