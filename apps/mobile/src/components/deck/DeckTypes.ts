export type Card = {
  id: string;
  front: string;
  back: string;
  imageUrl?: string | null;
  audioUrl?: string | null;
  category?: string;
};

export type SharedUser = {
  id: string;
  email: string;
};

export type DeckStats = {
  totalCards: number;
  reviewedCards: number;
  newCards: number;
  cardStatus: {
    newCards: number;
    learning: number;
    reviewing: number;
    mastered: number;
  };
  memoryHealthScore: number;
  avgRecallProbability: number;
  volatileCards: { high: number; moderate: number; low: number };
  topVolatileCards: Array<{
    cardId: string;
    front: string;
    volatilityScore: number;
    priority: "high" | "moderate" | "low";
  }>;
  expectedDecay: Array<{ day: number; expectedRecall: number }>;
  weeklyActivity: number[];
};
