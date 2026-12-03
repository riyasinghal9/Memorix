import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../prisma.js";

const createTagSchema = z.object({
  name: z.string().min(1).max(50).transform((v) => v.trim().toLowerCase()),
});

const attachTagSchema = z.object({
  tagName: z.string().min(1).max(50).transform((v) => v.trim().toLowerCase()),
});

export async function tagRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  // List all tags
  app.get("/tags", async () => {
    const tags = await prisma.tag.findMany({
      orderBy: { name: "asc" },
      include: { _count: { select: { cards: true, decks: true } } },
    });
    return tags.map((t) => ({
      id: t.id,
      name: t.name,
      cardCount: t._count.cards,
      deckCount: t._count.decks,
    }));
  });

  // Create a tag
  app.post("/tags", async (req, reply) => {
    const body = createTagSchema.parse(req.body);
    const existing = await prisma.tag.findUnique({ where: { name: body.name } });
    if (existing) return reply.status(409).send({ message: "Tag already exists", tag: existing });

    const tag = await prisma.tag.create({ data: { name: body.name } });
    return tag;
  });

  // Delete a tag
  app.delete<{ Params: { tagId: string } }>("/tags/:tagId", async (req, reply) => {
    const { tagId } = req.params;
    const tag = await prisma.tag.findUnique({ where: { id: tagId } });
    if (!tag) return reply.status(404).send({ message: "Tag not found" });

    await prisma.tag.delete({ where: { id: tagId } });
    return { ok: true };
  });

  // Attach a tag to a card
  app.post<{ Params: { cardId: string } }>("/cards/:cardId/tags", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const { cardId } = req.params;
    const body = attachTagSchema.parse(req.body);

    const card = await prisma.card.findFirst({
      where: { publicId: cardId },
      include: { deck: true },
    });
    if (!card) return reply.status(404).send({ message: "Card not found" });
    if (card.deck.ownerUserId !== userId)
      return reply.status(403).send({ message: "You can only tag your own cards" });

    // Upsert the tag
    const tag = await prisma.tag.upsert({
      where: { name: body.tagName },
      create: { name: body.tagName },
      update: {},
    });

    // Connect tag to card (idempotent)
    await prisma.card.update({
      where: { id: card.id },
      data: { tags: { connect: { id: tag.id } } },
    });

    return { ok: true, tag };
  });

  // Remove a tag from a card
  app.delete<{ Params: { cardId: string; tagId: string } }>("/cards/:cardId/tags/:tagId", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const { cardId, tagId } = req.params;

    const card = await prisma.card.findFirst({
      where: { publicId: cardId },
      include: { deck: true },
    });
    if (!card) return reply.status(404).send({ message: "Card not found" });
    if (card.deck.ownerUserId !== userId)
      return reply.status(403).send({ message: "You can only manage tags on your own cards" });

    await prisma.card.update({
      where: { id: card.id },
      data: { tags: { disconnect: { id: tagId } } },
    });

    return { ok: true };
  });

  // Get tags for a card
  app.get<{ Params: { cardId: string } }>("/cards/:cardId/tags", async (req) => {
    const { cardId } = req.params;
    const card = await prisma.card.findFirst({
      where: { publicId: cardId },
      include: { tags: true },
    });
    if (!card) return [];
    return card.tags;
  });

  // Attach a tag to a deck
  app.post<{ Params: { deckId: string } }>("/decks/:deckId/tags", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const { deckId } = req.params;
    const body = attachTagSchema.parse(req.body);

    const deck = await prisma.deck.findFirst({ where: { publicId: deckId } });
    if (!deck) return reply.status(404).send({ message: "Deck not found" });
    if (deck.ownerUserId !== userId)
      return reply.status(403).send({ message: "You can only tag your own decks" });

    const tag = await prisma.tag.upsert({
      where: { name: body.tagName },
      create: { name: body.tagName },
      update: {},
    });

    await prisma.deck.update({
      where: { id: deck.id },
      data: { tags: { connect: { id: tag.id } } },
    });

    return { ok: true, tag };
  });

  // Remove a tag from a deck
  app.delete<{ Params: { deckId: string; tagId: string } }>("/decks/:deckId/tags/:tagId", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const { deckId, tagId } = req.params;

    const deck = await prisma.deck.findFirst({ where: { publicId: deckId } });
    if (!deck) return reply.status(404).send({ message: "Deck not found" });
    if (deck.ownerUserId !== userId)
      return reply.status(403).send({ message: "You can only manage tags on your own decks" });

    await prisma.deck.update({
      where: { id: deck.id },
      data: { tags: { disconnect: { id: tagId } } },
    });

    return { ok: true };
  });

  // Get tags for a deck
  app.get<{ Params: { deckId: string } }>("/decks/:deckId/tags", async (req) => {
    const { deckId } = req.params;
    const deck = await prisma.deck.findFirst({
      where: { publicId: deckId },
      include: { tags: true },
    });
    if (!deck) return [];
    return deck.tags;
  });

  // Search cards by tag
  app.get<{ Querystring: { tag: string } }>("/search/by-tag", async (req) => {
    const userId = (req.user as any).sub as string;
    const { tag } = req.query as { tag: string };
    if (!tag) return [];

    const cards = await prisma.card.findMany({
      where: {
        tags: { some: { name: tag.toLowerCase() } },
        deck: {
          OR: [
            { ownerUserId: userId },
            { isPublicCatalog: true },
          ],
        },
      },
      include: { deck: { select: { publicId: true, title: true } }, tags: true },
    });

    return cards.map((c) => ({
      id: c.publicId,
      front: c.front,
      back: c.back,
      deckId: c.deck.publicId,
      deckTitle: c.deck.title,
      cardType: c.cardType,
      category: c.category,
      tags: c.tags.map((t) => ({ id: t.id, name: t.name })),
    }));
  });
}
