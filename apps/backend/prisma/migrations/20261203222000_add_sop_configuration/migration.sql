CREATE TABLE "SopConfiguration" (
  "id" TEXT NOT NULL DEFAULT 'global',
  "questionMaxChars" INTEGER NOT NULL DEFAULT 500,
  "answerMaxChars" INTEGER NOT NULL DEFAULT 1000,
  "explanationMaxChars" INTEGER NOT NULL DEFAULT 500,
  "questionMaxLineBreaks" INTEGER NOT NULL DEFAULT 2,
  "endingPunctuationMinChars" INTEGER NOT NULL DEFAULT 80,
  "disallowHtml" BOOLEAN NOT NULL DEFAULT true,
  "checkRepeatedSpaces" BOOLEAN NOT NULL DEFAULT true,
  "checkPunctuationSpacing" BOOLEAN NOT NULL DEFAULT true,
  "requireCapitalizedStart" BOOLEAN NOT NULL DEFAULT true,
  "checkRepeatedWords" BOOLEAN NOT NULL DEFAULT true,
  "checkCommonTypos" BOOLEAN NOT NULL DEFAULT true,
  "requireEndingPunctuation" BOOLEAN NOT NULL DEFAULT true,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SopConfiguration_pkey" PRIMARY KEY ("id")
);

INSERT INTO "SopConfiguration" ("id") VALUES ('global');
