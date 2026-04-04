export type SubscriptionTier = "FREE" | "STARTER" | "PRO";

export type UserDTO = {
  id: string;
  email: string;
  displayName: string | null;
  tier: SubscriptionTier;
};

export type AuthLoginRequest = { email: string; password: string };
export type AuthRegisterRequest = {
  email: string;
  password: string;
  displayName?: string;
};
export type AuthResponse = { token: string; user: UserDTO };

export type DeckDTO = {
  id: string;
  title: string;
  description: string | null;
  tierRequired: SubscriptionTier;
  isPublicCatalog: boolean;
  ownerUserId: string | null; // null => catalog deck created by the startup
};

export type CardCategory = "factual" | "conceptual";

export type CardDTO = {
  id: string;
  deckId: string;
  front: string;
  back: string;
  imageUrl?: string | null;
  audioUrl?: string | null;
  cardType?: string;
  category?: CardCategory;
};


