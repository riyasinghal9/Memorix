import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../prisma.js";

const createCommentSchema = z.object({
  content: z.string().min(1).max(2000),
});

export async function commentRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  // Get comments for a deck
  app.get<{ Params: { deckId: string } }>("/decks/:deckId/comments", async (req, reply) => {
    const { deckId } = req.params;

    const deck = await prisma.deck.findFirst({ where: { publicId: deckId } });
    if (!deck) return reply.status(404).send({ message: "Deck not found" });

    const comments = await prisma.comment.findMany({
      where: { deckId: deck.id },
      include: {
        user: { select: { id: true, email: true, displayName: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    return comments.map((c) => ({
      id: c.id,
      content: c.content,
      createdAt: c.createdAt,
      user: {
        id: c.user.id,
        email: c.user.email,
        displayName: c.user.displayName,
      },
    }));
  });

  // Add a comment to a deck
  app.post<{ Params: { deckId: string } }>("/decks/:deckId/comments", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const { deckId } = req.params;
    const body = createCommentSchema.parse(req.body);

    const deck = await prisma.deck.findFirst({ where: { publicId: deckId } });
    if (!deck) return reply.status(404).send({ message: "Deck not found" });

    // Allow commenting if: owner, public catalog, or shared with user
    const isOwner = deck.ownerUserId === userId;
    const isPublic = deck.isPublicCatalog;
    let isSharedWith = false;
    if (!isOwner && !isPublic) {
      const shared = await prisma.deckSharedWith.findFirst({
        where: { deckId: deck.id, userId },
      });
      isSharedWith = !!shared;
    }

    if (!isOwner && !isPublic && !isSharedWith) {
      return reply.status(403).send({ message: "You don't have access to this deck" });
    }

    const comment = await prisma.comment.create({
      data: {
        deckId: deck.id,
        userId,
        content: body.content,
      },
      include: {
        user: { select: { id: true, email: true, displayName: true } },
      },
    });

    return {
      id: comment.id,
      content: comment.content,
      createdAt: comment.createdAt,
      user: {
        id: comment.user.id,
        email: comment.user.email,
        displayName: comment.user.displayName,
      },
    };
  });

  // Delete a comment (only author)
  app.delete<{ Params: { commentId: string } }>("/comments/:commentId", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const { commentId } = req.params;

    const comment = await prisma.comment.findUnique({ where: { id: commentId } });
    if (!comment) return reply.status(404).send({ message: "Comment not found" });
    if (comment.userId !== userId) {
      return reply.status(403).send({ message: "You can only delete your own comments" });
    }

    await prisma.comment.delete({ where: { id: commentId } });
    return { ok: true };
  });
}
