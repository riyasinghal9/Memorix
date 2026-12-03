import type { FastifyInstance } from "fastify";
import { prisma } from "../prisma.js";

export async function progressRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  // Endpoint to fetch progress details for a specific card
  app.get<{ Params: { cardId: string } }>("/progress/:cardId", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const { cardId } = req.params;

    // cardId from client is publicId, find the card by publicId
    const card = await prisma.card.findFirst({ where: { publicId: cardId } });
    if (!card) {
      return reply.status(404).send({ error: "Card not found." });
    }

    const progress = await prisma.cardProgress.findUnique({
      where: { userId_cardId: { userId, cardId: card.id } }, // Use internal id
      select: {
        easeFactor: true,
        intervalDays: true,
        repetitions: true,
        difficulty: true,
        lapseCount: true,
        consecutiveCorrect: true,
        totalReviews: true,
        lastGrade: true,
        recallProbability: true,
        forgettingFrequency: true,
        examRepeatProbability: true,
      },
    });

    if (!progress) {
      return reply.status(404).send({ error: "Progress not found for the specified card." });
    }

    return { progress };
  });
}