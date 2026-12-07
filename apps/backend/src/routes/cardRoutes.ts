import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { checkSopGuidelines, COGNITIVE_TAGS, type CardCategory } from "@flashcards/shared";
import { prisma } from "../prisma.js";
import { generatePublicId } from "../utils/publicId.js";
import { clozeFront, parseClozeInput } from "../cloze.js";
import { getSopSettings } from "../sopSettings.js";

const cardCategoryValues = COGNITIVE_TAGS.map((tag) => tag.value) as [CardCategory, ...CardCategory[]];
const cardCategorySchema = z.enum(cardCategoryValues);

/** Generates a unique card publicId, retrying up to 5 times on collision. */
async function uniqueCardPublicId(): Promise<string> {
  for (let i = 0; i < 5; i++) {
    const id = generatePublicId();
    const exists = await prisma.card.findUnique({ where: { publicId: id } });
    if (!exists) return id;
  }
  // Extremely unlikely — fallback to longer ID
  return generatePublicId(8);
}

async function isStudent(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
  return user?.role === "STUDENT";
}

const createCardSchema = z.object({
  deckId: z.string().min(1),
  front: z.string().max(5000).optional().default(""),
  back: z.string().max(5000).optional().default(""),
  explanation: z.string().max(5000).optional().nullable(),
  difficulty: z.number().int().min(0).max(4).optional().default(0),
  imageUrl: z.string().url().optional().nullable(),
  audioUrl: z.string().url().optional().nullable(),
  cardType: z.enum(["basic", "cloze"]).optional().default("basic"),
  category: cardCategorySchema.optional().default("factual"),
  clozeText: z.string().max(5000).optional().nullable(),
  personalNote: z.string().optional().nullable(),
  subjectId: z.string().optional().nullable(),
  topicId: z.string().optional().nullable(),
  subtopicId: z.string().optional().nullable(),
});

export async function cardRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  app.get("/decks/:deckId/cards", async (req) => {
    const userId = (req.user as any).sub as string;
    const { deckId } = req.params as any;

    // deckId from client is publicId, find the deck by publicId
    // Allow access if: user owns the deck, deck is public catalog, or deck is shared with user
    const deck = await prisma.deck.findFirst({
      where: { publicId: deckId },
    });
    if (!deck) return [];

    // Check access: owner, public catalog, or shared with user
    const isOwner = deck.ownerUserId === userId;
    const isPublic = deck.isPublicCatalog;
    let isSharedWith = false;
    if (!isOwner && !isPublic) {
      const shared = await prisma.deckSharedWith.findFirst({
        where: { deckId: deck.id, userId },
      });
      isSharedWith = !!shared;
    }

    if (!isOwner && !isPublic && !isSharedWith) return [];

    const cards = await prisma.card.findMany({ 
      where: { deckId: deck.id },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });
    
    return cards.map(card => ({ ...card, id: card.publicId, deckId: deck.publicId }));
  });

  app.post("/cards", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const body = createCardSchema.parse(req.body);

    // deckId from client is publicId, find the deck by publicId
    const deck = await prisma.deck.findFirst({ where: { publicId: body.deckId, ownerUserId: userId } });
    if (!deck) return reply.code(403).send({ message: "You can only add cards to your own decks" });

    // Cloze cards may provide their answer inline as [answer].
    let front = body.front;
    let back = body.back;
    let clozeText = body.clozeText;

    if (body.cardType === "cloze") {
      const parsed = parseClozeInput(body.clozeText ?? body.front, body.back);
      if (typeof parsed === "string") {
        return reply.code(400).send({ message: parsed });
      }
      clozeText = parsed.clozeText;
      front = clozeFront(parsed.clozeText);
      back = parsed.answer;
    } else if (!front.trim() || !back.trim()) {
      return reply.code(400).send({ message: "Both front and back are required." });
    }

    if (!(await isStudent(userId))) {
      const settings = await getSopSettings();
      const violations = checkSopGuidelines(
        body.cardType === "cloze" ? clozeText ?? "" : front,
        back,
        body.explanation ?? "",
        settings,
      );
      if (violations.length > 0) {
        return reply.code(400).send({ message: `Card does not meet the current SOP: ${violations.join(" ")}`, violations });
      }
    }

    const lastCard = await prisma.card.findFirst({
      where: { deckId: deck.id },
      orderBy: [{ sortOrder: "desc" }, { createdAt: "desc" }],
      select: { sortOrder: true },
    });
    const card = await prisma.card.create({
      data: {
        publicId: await uniqueCardPublicId(),
        deckId: deck.id,
        sortOrder: (lastCard?.sortOrder ?? -1) + 1,
        front,
        back,
        explanation: body.explanation ?? null,
        difficulty: body.difficulty ?? 0,
        imageUrl: body.imageUrl ?? null,
        audioUrl: body.audioUrl ?? null,
        cardType: body.cardType || "basic",
        category: body.category || "factual",
        clozeText,
        personalNote: body.personalNote ?? null,
        subjectId: body.subjectId ?? null,
        topicId: body.topicId ?? null,
        subtopicId: body.subtopicId ?? null,
      },
    });
    
    return { ...card, id: card.publicId, deckId: deck.publicId };
  });

  // Update a card
  const updateCardSchema = z.object({
    front: z.string().min(1).max(5000).optional(),
    back: z.string().min(1).max(5000).optional(),
    explanation: z.string().max(5000).optional().nullable(),
    difficulty: z.number().int().min(0).max(4).optional(),
    category: cardCategorySchema.optional(),
    clozeText: z.string().optional().nullable(),
    personalNote: z.string().optional().nullable(),
    subjectId: z.string().optional().nullable(),
    topicId: z.string().optional().nullable(),
    subtopicId: z.string().optional().nullable(),
  });

  app.put<{ Params: { cardId: string } }>("/cards/:cardId", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const { cardId } = req.params;
    const body = updateCardSchema.parse(req.body);

    const card = await prisma.card.findFirst({
      where: { publicId: cardId },
      include: { deck: true },
    });
    if (!card) return reply.status(404).send({ message: "Card not found" });
    if (card.deck.ownerUserId !== userId)
      return reply.status(403).send({ message: "You can only edit your own cards" });

    // Block editing approved cards (immutable base layer)
    if ((card as any).cardStatus === "APPROVED") {
      return reply.status(403).send({ message: "Approved cards are immutable. Create a new version instead." });
    }

    // SOP enforcement on updated content
    const newFront = body.front ?? card.front;
    const newBack = body.back ?? card.back;
    const newExplanation = body.explanation !== undefined ? body.explanation : (card as any).explanation;
    if (!(await isStudent(userId))) {
      const settings = await getSopSettings();
      const violations = checkSopGuidelines(newFront, newBack, newExplanation ?? "", settings);
      if (violations.length > 0) {
        return reply.code(400).send({ message: `Card does not meet the current SOP: ${violations.join(" ")}`, violations });
      }
    }

    // Snapshot current version before updating (with editedBy)
    await prisma.cardVersion.create({
      data: {
        cardId: card.id,
        front: card.front,
        back: card.back,
        clozeText: card.clozeText ?? null,
        caseStem: card.caseStem,
        cardData: card.cardData as any,
        imageUrl: card.imageUrl,
        editedBy: userId,
      },
    });

    const updated = await prisma.card.update({
      where: { id: card.id },
      data: {
        ...(body.front !== undefined && { front: body.front }),
        ...(body.back !== undefined && { back: body.back }),
        ...(body.explanation !== undefined && { explanation: body.explanation }),
        ...(body.difficulty !== undefined && { difficulty: body.difficulty }),
        ...(body.category !== undefined && { category: body.category }),
        ...(body.clozeText !== undefined && { clozeText: body.clozeText }),
        ...(body.personalNote !== undefined && { personalNote: body.personalNote }),
        ...(body.subjectId !== undefined && { subjectId: body.subjectId }),
        ...(body.topicId !== undefined && { topicId: body.topicId }),
        ...(body.subtopicId !== undefined && { subtopicId: body.subtopicId }),
      },
    });

    return { ...updated, id: updated.publicId, deckId: card.deck.publicId };
  });

  // Delete a card
  app.delete<{ Params: { cardId: string } }>("/cards/:cardId", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const { cardId } = req.params;

    const card = await prisma.card.findFirst({
      where: { publicId: cardId },
      include: { deck: true },
    });
    if (!card) return reply.status(404).send({ message: "Card not found" });
    if (card.deck.ownerUserId !== userId)
      return reply.status(403).send({ message: "You can only delete your own cards" });

    await prisma.card.delete({ where: { id: card.id } });
    return { ok: true };
  });

  // Get version history for a card (owner only)
  app.get<{ Params: { cardId: string } }>("/cards/:cardId/versions", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const { cardId } = req.params;

    const card = await prisma.card.findFirst({
      where: { publicId: cardId },
      include: { deck: true },
    });
    if (!card) return reply.status(404).send({ message: "Card not found" });
    if (card.deck.ownerUserId !== userId)
      return reply.status(403).send({ message: "Access denied" });

    const versions = await prisma.cardVersion.findMany({
      where: { cardId: card.id },
      orderBy: { editedAt: "desc" },
    });
    return versions;
  });

  // Search across all accessible cards
  app.get("/cards/search", async (req) => {
    const userId = (req.user as any).sub as string;
    const { q, deckId } = req.query as { q?: string; deckId?: string };

    if (!q || q.trim().length === 0) return [];

    const searchTerm = q.trim();

    // Build deck filter: user's own decks + public catalog + shared
    let deckFilter: any;
    if (deckId) {
      const deck = await prisma.deck.findFirst({ where: { publicId: deckId } });
      if (!deck) return [];
      deckFilter = { id: deck.id };
    } else {
      const sharedRecords = await prisma.deckSharedWith.findMany({ where: { userId }, select: { deckId: true } });
      const sharedDeckIds = sharedRecords.map((r: { deckId: string }) => r.deckId);
      deckFilter = {
        OR: [
          { ownerUserId: userId },
          { isPublicCatalog: true },
          ...(sharedDeckIds.length > 0 ? [{ id: { in: sharedDeckIds } }] : []),
        ],
      };
    }

    // ── Direct publicId lookup ──────────────────────────────────────────
    // If the query is 6–26 alphanumeric chars it might be a card ID.
    // Return the matched card immediately without a full-text scan.
    if (/^[A-Z0-9]{6,26}$/i.test(searchTerm)) {
      const directCard = await prisma.card.findFirst({
        where: { publicId: searchTerm.toUpperCase() },
        include: {
          deck: {
            select: {
              id: true, publicId: true, title: true,
              ownerUserId: true, isPublicCatalog: true,
            },
          },
        },
      });

      if (directCard) {
        const isOwner  = directCard.deck.ownerUserId === userId;
        const isPublic = directCard.deck.isPublicCatalog;
        let   isShared = false;
        if (!isOwner && !isPublic) {
          const shared = await prisma.deckSharedWith.findFirst({
            where: { deckId: directCard.deck.id, userId },
          });
          isShared = !!shared;
        }

        if (isOwner || isPublic || isShared) {
          return [{
            id: directCard.publicId,
            front: directCard.front,
            back: directCard.back,
            cardType: directCard.cardType,
            category: directCard.category,
            imageUrl: directCard.imageUrl,
            audioUrl: directCard.audioUrl,
            deckId: directCard.deck.publicId,
            deckTitle: directCard.deck.title,
            isDirectMatch: true,
          }];
        }
      }
    }

    // ── Keyword search ──────────────────────────────────────────────────
    const cards = await prisma.card.findMany({
      where: {
        deck: deckFilter,
        OR: [
          { front: { contains: searchTerm } },
          { back: { contains: searchTerm } },
        ],
      },
      include: { deck: { select: { publicId: true, title: true } } },
      take: 50,
      orderBy: { updatedAt: "desc" },
    });

    return cards.map((c) => ({
      id: c.publicId,
      front: c.front,
      back: c.back,
      cardType: c.cardType,
      category: c.category,
      imageUrl: c.imageUrl,
      audioUrl: c.audioUrl,
      deckId: c.deck.publicId,
      deckTitle: c.deck.title,
    }));
  });

  // ── Duplicate Detection ───────────────────────────────────────────
  // Keyword-based matching: "Similar question exists in Deck X"
  app.get("/cards/duplicates", async (req) => {
    const { question } = req.query as { question?: string };
    if (!question || question.trim().length < 5) return [];

    // Extract meaningful keywords (3+ chars, skip stop words)
    const STOP_WORDS = new Set(["the", "and", "for", "are", "but", "not", "you", "all", "can", "had", "her", "was", "one", "our", "out", "has", "his", "how", "its", "may", "new", "now", "old", "see", "way", "who", "did", "get", "let", "say", "she", "too", "use", "what", "which", "with", "from", "this", "that", "they", "been", "have", "into", "will", "most", "then", "them"]);
    const keywords = question
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, "")
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));

    if (keywords.length === 0) return [];

    // Search for cards matching any of the keywords
    const orConditions = keywords.slice(0, 5).map((kw) => ({
      front: { contains: kw },
    }));

    const matches = await prisma.card.findMany({
      where: { OR: orConditions },
      include: { deck: { select: { publicId: true, title: true } } },
      take: 10,
      orderBy: { updatedAt: "desc" },
    });

    // Score by how many keywords match
    return matches
      .map((c) => {
        const lowerFront = c.front.toLowerCase();
        const matchCount = keywords.filter((kw) => lowerFront.includes(kw)).length;
        return {
          id: c.publicId,
          front: c.front,
          deckId: c.deck.publicId,
          deckTitle: c.deck.title,
          matchScore: Math.round((matchCount / keywords.length) * 100),
        };
      })
      .filter((m) => m.matchScore >= 40)
      .sort((a, b) => b.matchScore - a.matchScore);
  });

}
