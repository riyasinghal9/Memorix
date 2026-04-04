import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../prisma.js";
import { generatePublicId } from "../utils/publicId.js";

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

const createCardSchema = z.object({
  deckId: z.string().min(1),
  front: z.string().min(1),
  back: z.string().min(1),
  imageUrl: z.string().url().optional().nullable(),
  audioUrl: z.string().url().optional().nullable(),
  cardType: z.enum(["basic", "cloze"]).optional().default("basic"),
  category: z.enum(["factual", "conceptual"]).optional().default("factual"),
  clozeText: z.string().optional().nullable(),
  personalNote: z.string().optional().nullable(),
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
      orderBy: { updatedAt: "desc" } 
    });
    
    return cards.map(card => ({ ...card, id: card.publicId, deckId: deck.publicId }));
  });

  app.post("/cards", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const body = createCardSchema.parse(req.body);

    // deckId from client is publicId, find the deck by publicId
    const deck = await prisma.deck.findFirst({ where: { publicId: body.deckId, ownerUserId: userId } });
    if (!deck) return reply.code(403).send({ message: "You can only add cards to your own decks" });

    // For cloze cards, validate clozeText and auto-generate front/back if needed
    let front = body.front;
    let back = body.back;
    let clozeText = body.clozeText;

    if (body.cardType === "cloze") {
      if (!body.clozeText) {
        return reply.code(400).send({ message: "Cloze cards require clozeText" });
      }

      // Validate {{blank}} syntax (not Anki-style {{c1::answer}})
      if (!body.clozeText.includes("{{blank}}")) {
        return reply.code(400).send({ message: 'Cloze text must contain at least one {{blank}} marker' });
      }

      // front shows clozeText with {{blank}} replaced by [...]
      front = body.clozeText.replace(/\{\{blank\}\}/g, "[...]");
      // back is the revealed answer (provided by the user in the back field)
      back = body.back;
      clozeText = body.clozeText;
    }

    const card = await prisma.card.create({
      data: {
        publicId: await uniqueCardPublicId(),
        deckId: deck.id,
        front,
        back,
        imageUrl: body.imageUrl ?? null,
        audioUrl: body.audioUrl ?? null,
        cardType: body.cardType || "basic",
        category: body.category || "factual",
        clozeText,
        personalNote: body.personalNote ?? null,
      },
    });
    
    return { ...card, id: card.publicId, deckId: deck.publicId };
  });

  // Update a card
  const updateCardSchema = z.object({
    front: z.string().min(1).optional(),
    back: z.string().min(1).optional(),
    category: z.enum(["factual", "conceptual"]).optional(),
    clozeText: z.string().optional().nullable(),
    personalNote: z.string().optional().nullable(),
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

    // Snapshot current version before updating
    await prisma.cardVersion.create({
      data: {
        cardId: card.id,
        front: card.front,
        back: card.back,
        clozeText: card.clozeText ?? null,
      },
    });

    const updated = await prisma.card.update({
      where: { id: card.id },
      data: {
        ...(body.front !== undefined && { front: body.front }),
        ...(body.back !== undefined && { back: body.back }),
        ...(body.category !== undefined && { category: body.category }),
        ...(body.clozeText !== undefined && { clozeText: body.clozeText }),
        ...(body.personalNote !== undefined && { personalNote: body.personalNote }),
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
}
