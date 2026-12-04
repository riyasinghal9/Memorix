ALTER TABLE "Card"
  ADD COLUMN "caseStem" TEXT,
  ADD COLUMN "cardData" JSONB;

ALTER TABLE "CardVersion"
  ADD COLUMN "caseStem" TEXT,
  ADD COLUMN "cardData" JSONB,
  ADD COLUMN "imageUrl" TEXT;
