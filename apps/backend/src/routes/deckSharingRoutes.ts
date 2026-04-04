import type { FastifyInstance } from "fastify";
import { prisma } from "../prisma.js";

export async function deckSharingRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  // Share a deck with another user by email
  app.post<{ Params: { deckId: string }; Body: { email: string } }>("/decks/:deckId/share", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const { deckId } = req.params;
    const { email } = req.body as { email: string };

    if (!email) {
      return reply.status(400).send({ message: "Email is required." });
    }

    // deckId from client is publicId, find the deck by publicId
    const deck = await prisma.deck.findFirst({ where: { publicId: deckId } });
    if (!deck || deck.ownerUserId !== userId) {
      return reply.status(403).send({ message: "You do not have permission to share this deck." });
    }

    // Find the user to share with by email
    const targetUser = await prisma.user.findUnique({ where: { email } });
    if (!targetUser) {
      return reply.status(404).send({ message: "No user found with that email." });
    }

    if (targetUser.id === userId) {
      return reply.status(400).send({ message: "You cannot share a deck with yourself." });
    }

    // Check if already shared
    const existing = await prisma.deckSharedWith.findFirst({
      where: { deckId: deck.id, userId: targetUser.id },
    });
    if (existing) {
      return reply.status(409).send({ message: "Deck is already shared with this user." });
    }

    // Add the shared user to the DeckSharedWith model using internal id
    await prisma.deckSharedWith.create({
      data: {
        deckId: deck.id,
        userId: targetUser.id,
      },
    });

    return { message: "Deck shared successfully." };
  });

  // Get users a deck is shared with — supports both route names
  async function getSharedUsersHandler(req: any, reply: any) {
    const userId = (req.user as any).sub as string;
    const { deckId } = req.params as { deckId: string };

    // deckId from client is publicId, find the deck by publicId
    const deck = await prisma.deck.findFirst({ where: { publicId: deckId } });
    if (!deck || deck.ownerUserId !== userId) {
      return reply.status(403).send({ message: "You do not have permission to view this deck's sharing details." });
    }

    // Fetch shared users using internal id, return their emails
    const sharedRecords = await prisma.deckSharedWith.findMany({
      where: { deckId: deck.id },
    });

    // Resolve user emails
    const sharedUsers = [];
    for (const record of sharedRecords) {
      const user = await prisma.user.findUnique({
        where: { id: record.userId },
        select: { id: true, email: true },
      });
      if (user) sharedUsers.push(user);
    }

    return sharedUsers;
  }

  // Register both route names so mobile's /shared-users and any other caller using /shared-with both work
  app.get<{ Params: { deckId: string } }>("/decks/:deckId/shared-users", getSharedUsersHandler);
  app.get<{ Params: { deckId: string } }>("/decks/:deckId/shared-with", getSharedUsersHandler);
}
