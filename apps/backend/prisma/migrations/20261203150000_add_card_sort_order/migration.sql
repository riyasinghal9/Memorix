ALTER TABLE "Card" ADD COLUMN "sortOrder" INTEGER NOT NULL DEFAULT 0;

WITH ordered_cards AS (
  SELECT
    "id",
    ROW_NUMBER() OVER (PARTITION BY "deckId" ORDER BY "createdAt", "id") - 1 AS position
  FROM "Card"
)
UPDATE "Card"
SET "sortOrder" = ordered_cards.position
FROM ordered_cards
WHERE "Card"."id" = ordered_cards."id";

CREATE INDEX "Card_deckId_sortOrder_idx" ON "Card"("deckId", "sortOrder");
