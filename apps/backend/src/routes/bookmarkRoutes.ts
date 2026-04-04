import type { FastifyInstance } from "fastify";
import { prisma } from "../prisma.js";

export async function bookmarkRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  // POST /bookmarks/:cardId — add bookmark (idempotent)
  app.post<{ Params: { cardId: string } }>("/bookmarks/:cardId", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const card = await prisma.card.findFirst({ where: { publicId: req.params.cardId } });
    if (!card) return reply.status(404).send({ message: "Card not found." });

    await prisma.bookmark.upsert({
      where:  { userId_cardId: { userId, cardId: card.id } },
      create: { userId, cardId: card.id },
      update: {},
    });
    return { bookmarked: true };
  });

  // DELETE /bookmarks/:cardId — remove bookmark
  app.delete<{ Params: { cardId: string } }>("/bookmarks/:cardId", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const card = await prisma.card.findFirst({ where: { publicId: req.params.cardId } });
    if (!card) return reply.status(404).send({ message: "Card not found." });

    await prisma.bookmark.deleteMany({ where: { userId, cardId: card.id } });
    return { bookmarked: false };
  });

  // GET /bookmarks — list all bookmarked cards with card + deck info
  app.get("/bookmarks", async (req) => {
    const userId = (req.user as any).sub as string;
    const bookmarks = await prisma.bookmark.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      include: {
        card: {
          select: {
            publicId: true,
            front:    true,
            back:     true,
            clozeText: true,
            cardType:  true,
            imageUrl:  true,
            deck: { select: { publicId: true, title: true } },
          },
        },
      },
    });

    return bookmarks.map((b) => ({
      id:        b.id,
      cardId:    b.card.publicId,
      front:     b.card.front,
      back:      b.card.back,
      clozeText: b.card.clozeText,
      cardType:  b.card.cardType,
      imageUrl:  b.card.imageUrl,
      deckId:    b.card.deck.publicId,
      deckTitle: b.card.deck.title,
      savedAt:   b.createdAt,
    }));
  });
}
