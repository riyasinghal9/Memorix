import type { FastifyInstance } from "fastify";
import { prisma } from "../prisma.js";
import { writeFile, mkdir } from "fs/promises";
import { join } from "path";
import { randomBytes } from "crypto";

export async function cardMediaRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  // Ensure uploads directory exists
  const uploadsDir = join(process.cwd(), "uploads");
  await mkdir(uploadsDir, { recursive: true });
  await mkdir(join(uploadsDir, "images"), { recursive: true });
  await mkdir(join(uploadsDir, "audio"), { recursive: true });

  // Upload image for a card
  app.post("/cards/:cardId/upload-image", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const cardIdParam = (req.params as any).cardId;

    // cardId from client is publicId, find the card by publicId
    const card = await prisma.card.findFirst({
      where: { publicId: cardIdParam },
      include: { deck: true },
    });

    if (!card || card.deck.ownerUserId !== userId) {
      return reply.status(403).send({ error: "Permission denied" });
    }

    try {
      const data = await req.file();
      if (!data) {
        return reply.status(400).send({ error: "No file uploaded" });
      }

      // Validate file type
      const allowedTypes = ["image/jpeg", "image/jpg", "image/png", "image/gif", "image/webp"];
      if (!allowedTypes.includes(data.mimetype)) {
        return reply.status(400).send({ error: "Invalid image type. Allowed: jpeg, jpg, png, gif, webp" });
      }

      // Generate unique filename
      const ext = data.filename.split(".").pop() || "jpg";
      const filename = `${randomBytes(16).toString("hex")}.${ext}`;
      const filepath = join(uploadsDir, "images", filename);

      // Save file
      const buffer = await data.toBuffer();
      await writeFile(filepath, buffer);

      // Update card with image URL
      const imageUrl = `/uploads/images/${filename}`;
      await prisma.card.update({
        where: { id: card.id },
        data: { imageUrl },
      });

      return { imageUrl, message: "Image uploaded successfully" };
    } catch (error: any) {
      return reply.status(500).send({ error: error.message || "Upload failed" });
    }
  });

  // Upload audio for a card
  app.post("/cards/:cardId/upload-audio", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const cardIdParam = (req.params as any).cardId;

    // cardId from client is publicId, find the card by publicId
    const card = await prisma.card.findFirst({
      where: { publicId: cardIdParam },
      include: { deck: true },
    });

    if (!card || card.deck.ownerUserId !== userId) {
      return reply.status(403).send({ error: "Permission denied" });
    }

    try {
      const data = await req.file();
      if (!data) {
        return reply.status(400).send({ error: "No file uploaded" });
      }

      // Validate file type
      const allowedTypes = [
        "audio/mpeg", "audio/mp3", "audio/wav", "audio/m4a",
        "audio/x-m4a", "audio/mp4", "audio/aac", "audio/ogg"
      ];
      if (!allowedTypes.includes(data.mimetype)) {
        return reply.status(400).send({ 
          error: "Invalid audio type. Allowed: mp3, wav, m4a, aac, ogg" 
        });
      }

      // Generate unique filename
      const ext = data.filename.split(".").pop() || "mp3";
      const filename = `${randomBytes(16).toString("hex")}.${ext}`;
      const filepath = join(uploadsDir, "audio", filename);

      // Save file
      const buffer = await data.toBuffer();
      await writeFile(filepath, buffer);

      // Update card with audio URL
      const audioUrl = `/uploads/audio/${filename}`;
      await prisma.card.update({
        where: { id: card.id },
        data: { audioUrl },
      });

      return { audioUrl, message: "Audio uploaded successfully" };
    } catch (error: any) {
      return reply.status(500).send({ error: error.message || "Upload failed" });
    }
  });

  // Add media to a card (legacy URL-based)
  app.post("/cards/:cardId/media", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const cardIdParam = (req.params as any).cardId;
    const { mediaUrl } = req.body as { mediaUrl: string };

    // cardId from client is publicId, find the card by publicId
    const card = await prisma.card.findFirst({
      where: { publicId: cardIdParam },
      include: { deck: true },
    });
    if (!card || card.deck.ownerUserId !== userId) {
      return reply.status(403).send({ error: "You do not have permission to add media to this card." });
    }

    // Add the media URL to the CardMedia model using internal id
    await prisma.cardMedia.create({
      data: {
        cardId: card.id, // Use internal id
        mediaUrl,
      },
    });

    return { message: "Media added successfully." };
  });

  // Get media for a card
  app.get("/cards/:cardId/media", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const cardIdParam = (req.params as any).cardId;

    // cardId from client is publicId, find the card by publicId
    const card = await prisma.card.findFirst({
      where: { publicId: cardIdParam },
      include: { deck: true },
    });
    if (!card || card.deck.ownerUserId !== userId) {
      return reply.status(403).send({ error: "You do not have permission to view media for this card." });
    }

    // Fetch media URLs using internal id
    const media = await prisma.cardMedia.findMany({
      where: { cardId: card.id }, // Use internal id
      select: { mediaUrl: true },
    });

    return { media };
  });
}