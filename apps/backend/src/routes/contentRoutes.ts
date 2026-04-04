import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../prisma.js";

const REVIEWER_ROLES = ["ADMIN", "CONTENT_LEAD"];

async function getUserRole(userId: string): Promise<string | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true },
  });
  return (user as any)?.role ?? null;
}

export async function contentRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  // ── List all decks (governance view) ─────────────────────────────────
  // Admins/Leads: see all decks. Creators: see own decks only.
  app.get("/content/decks", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const role = await getUserRole(userId);
    if (!role) return reply.status(403).send({ message: "User not found." });

    const isReviewer = REVIEWER_ROLES.includes(role);
    const decks = await prisma.deck.findMany({
      where: isReviewer ? {} : { ownerUserId: userId },
      include: {
        owner: { select: { id: true, email: true, displayName: true } },
        _count: { select: { cards: true } },
      },
      orderBy: { updatedAt: "desc" },
    });

    return decks.map((d: any) => ({
      id: d.publicId,
      title: d.title,
      description: d.description,
      status: d.status ?? "DRAFT",
      assignedTo: d.assignedTo,
      targetCardCount: d.targetCardCount,
      deadline: d.deadline,
      submittedAt: d.submittedAt,
      reviewedAt: d.reviewedAt,
      reviewedBy: d.reviewedBy,
      rejectionReason: d.rejectionReason,
      cardCount: d._count.cards,
      creator: d.owner,
      createdAt: d.createdAt,
      updatedAt: d.updatedAt,
    }));
  });

  // ── Create a deck (with governance metadata) ─────────────────────────
  const createContentDeckSchema = z.object({
    title: z.string().min(1),
    description: z.string().optional(),
    creatorId: z.string().optional(),
    targetCardCount: z.number().int().positive().optional(),
    deadline: z.string().optional(),
  });

  app.post("/content/decks", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const role = await getUserRole(userId);
    if (!role) return reply.status(403).send({ message: "User not found." });
    if (!REVIEWER_ROLES.includes(role)) {
      return reply.status(403).send({ message: "Only admins and content leads can create governance decks." });
    }

    const body = createContentDeckSchema.parse(req.body);
    const ownerId = body.creatorId ?? userId;

    const deck = await prisma.deck.create({
      data: {
        publicId: (() => {
          const CHARSET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
          let id = "";
          for (let i = 0; i < 6; i++) id += CHARSET[Math.floor(Math.random() * CHARSET.length)];
          return id;
        })(),
        title: body.title,
        description: body.description ?? null,
        ownerUserId: ownerId,
        isPublicCatalog: false,
        tierRequired: "FREE",
        status: "DRAFT",
        assignedTo: ownerId,
        targetCardCount: body.targetCardCount ?? null,
        deadline: body.deadline ? new Date(body.deadline) : null,
      } as any,
    });

    return { ...deck, id: (deck as any).publicId, cardCount: 0 };
  });

  // ── Submit deck for review ────────────────────────────────────────────
  app.post<{ Params: { deckId: string } }>("/content/decks/:deckId/submit", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const { deckId } = req.params;

    const deck = await prisma.deck.findFirst({ where: { publicId: deckId } });
    if (!deck) return reply.status(404).send({ message: "Deck not found." });
    if (deck.ownerUserId !== userId) {
      return reply.status(403).send({ message: "Only the assigned creator can submit this deck." });
    }

    const status = (deck as any).status ?? "DRAFT";
    if (!["DRAFT", "REJECTED"].includes(status)) {
      return reply.status(400).send({ message: `Cannot submit deck with status: ${status}` });
    }

    const updated = await prisma.deck.update({
      where: { id: deck.id },
      data: { status: "SUBMITTED", submittedAt: new Date() } as any,
    });

    return { id: (updated as any).publicId, status: (updated as any).status };
  });

  // ── Approve deck ──────────────────────────────────────────────────────
  app.post<{ Params: { deckId: string } }>("/content/decks/:deckId/approve", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const role = await getUserRole(userId);
    if (!role || !REVIEWER_ROLES.includes(role)) {
      return reply.status(403).send({ message: "Only admins and content leads can approve decks." });
    }

    const { deckId } = req.params;
    const deck = await prisma.deck.findFirst({ where: { publicId: deckId } });
    if (!deck) return reply.status(404).send({ message: "Deck not found." });

    const updated = await prisma.deck.update({
      where: { id: deck.id },
      data: {
        status: "APPROVED",
        reviewedAt: new Date(),
        reviewedBy: userId,
        rejectionReason: null,
      } as any,
    });

    return { id: (updated as any).publicId, status: (updated as any).status };
  });

  // ── Reject deck ───────────────────────────────────────────────────────
  const rejectDeckSchema = z.object({ reason: z.string().min(1) });

  app.post<{ Params: { deckId: string } }>("/content/decks/:deckId/reject", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const role = await getUserRole(userId);
    if (!role || !REVIEWER_ROLES.includes(role)) {
      return reply.status(403).send({ message: "Only admins and content leads can reject decks." });
    }

    const { deckId } = req.params;
    const body = rejectDeckSchema.parse(req.body);
    const deck = await prisma.deck.findFirst({ where: { publicId: deckId } });
    if (!deck) return reply.status(404).send({ message: "Deck not found." });

    const updated = await prisma.deck.update({
      where: { id: deck.id },
      data: {
        status: "REJECTED",
        reviewedAt: new Date(),
        reviewedBy: userId,
        rejectionReason: body.reason,
      } as any,
    });

    return { id: (updated as any).publicId, status: (updated as any).status };
  });

  // ── Publish deck ──────────────────────────────────────────────────────
  app.post<{ Params: { deckId: string } }>("/content/decks/:deckId/publish", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const role = await getUserRole(userId);
    if (!role || role !== "ADMIN") {
      return reply.status(403).send({ message: "Only admins can publish decks." });
    }

    const { deckId } = req.params;
    const deck = await prisma.deck.findFirst({ where: { publicId: deckId } });
    if (!deck) return reply.status(404).send({ message: "Deck not found." });

    const updated = await prisma.deck.update({
      where: { id: deck.id },
      data: { status: "PUBLISHED", isPublicCatalog: true } as any,
    });

    return { id: (updated as any).publicId, status: (updated as any).status };
  });

  // ── Assign deck to a creator ──────────────────────────────────────────
  const assignSchema = z.object({
    creatorId: z.string().min(1),
    targetCardCount: z.number().int().positive().optional(),
    deadline: z.string().optional(),
  });

  app.post<{ Params: { deckId: string } }>("/content/decks/:deckId/assign", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const role = await getUserRole(userId);
    if (!role || !REVIEWER_ROLES.includes(role)) {
      return reply.status(403).send({ message: "Only admins and content leads can assign decks." });
    }

    const { deckId } = req.params;
    const body = assignSchema.parse(req.body);
    const deck = await prisma.deck.findFirst({ where: { publicId: deckId } });
    if (!deck) return reply.status(404).send({ message: "Deck not found." });

    const updated = await prisma.deck.update({
      where: { id: deck.id },
      data: {
        assignedTo: body.creatorId,
        ownerUserId: body.creatorId,
        targetCardCount: body.targetCardCount ?? null,
        deadline: body.deadline ? new Date(body.deadline) : null,
      } as any,
    });

    return { id: (updated as any).publicId, assignedTo: (updated as any).assignedTo };
  });

  // ── Get cards in a deck (with governance status) ──────────────────────
  app.get<{ Params: { deckId: string } }>("/content/decks/:deckId/cards", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const role = await getUserRole(userId);
    const { deckId } = req.params;

    const deck = await prisma.deck.findFirst({ where: { publicId: deckId } });
    if (!deck) return reply.status(404).send({ message: "Deck not found." });

    const isOwner = deck.ownerUserId === userId;
    const isReviewer = role && REVIEWER_ROLES.includes(role);
    if (!isOwner && !isReviewer) return reply.status(403).send({ message: "Access denied." });

    const cards = await prisma.card.findMany({
      where: { deckId: deck.id },
      orderBy: { createdAt: "asc" },
    });

    return cards.map((c: any) => ({
      id: c.publicId,
      front: c.front,
      back: c.back,
      category: c.category,
      cardType: c.cardType,
      cardStatus: c.cardStatus ?? "DRAFT",
      rejectionTag: c.rejectionTag,
      rejectionNote: c.rejectionNote,
    }));
  });

  // ── Approve a card ────────────────────────────────────────────────────
  app.post<{ Params: { cardId: string } }>("/content/cards/:cardId/approve", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const role = await getUserRole(userId);
    if (!role || !REVIEWER_ROLES.includes(role)) {
      return reply.status(403).send({ message: "Only admins and content leads can approve cards." });
    }

    const { cardId } = req.params;
    const card = await prisma.card.findFirst({ where: { publicId: cardId } });
    if (!card) return reply.status(404).send({ message: "Card not found." });

    const updated = await prisma.card.update({
      where: { id: card.id },
      data: { cardStatus: "APPROVED", rejectionTag: null, rejectionNote: null } as any,
    });

    return { id: (updated as any).publicId, cardStatus: (updated as any).cardStatus };
  });

  // ── Reject a card ─────────────────────────────────────────────────────
  const rejectCardSchema = z.object({
    rejectionTag: z.enum([
      "AMBIGUOUS_FRAMING",
      "MULTI_CONCEPT",
      "INCOMPLETE_ANSWER",
      "SOP_VIOLATION",
      "TAG_MISMATCH",
      "CLINICAL_INACCURACY",
    ]),
    rejectionNote: z.string().optional(),
  });

  app.post<{ Params: { cardId: string } }>("/content/cards/:cardId/reject", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const role = await getUserRole(userId);
    if (!role || !REVIEWER_ROLES.includes(role)) {
      return reply.status(403).send({ message: "Only admins and content leads can reject cards." });
    }

    const { cardId } = req.params;
    const body = rejectCardSchema.parse(req.body);
    const card = await prisma.card.findFirst({ where: { publicId: cardId } });
    if (!card) return reply.status(404).send({ message: "Card not found." });

    const updated = await prisma.card.update({
      where: { id: card.id },
      data: {
        cardStatus: "REJECTED",
        rejectionTag: body.rejectionTag,
        rejectionNote: body.rejectionNote ?? null,
      } as any,
    });

    return { id: (updated as any).publicId, cardStatus: (updated as any).cardStatus };
  });

  // ── Review queue (submitted decks) ───────────────────────────────────
  app.get("/content/queue", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const role = await getUserRole(userId);
    if (!role || !REVIEWER_ROLES.includes(role)) {
      return reply.status(403).send({ message: "Access denied." });
    }

    const decks = await prisma.deck.findMany({
      where: { status: { in: ["SUBMITTED", "UNDER_REVIEW"] } } as any,
      include: {
        owner: { select: { id: true, email: true, displayName: true } },
        _count: { select: { cards: true } },
      },
      orderBy: { submittedAt: "asc" } as any,
    });

    return decks.map((d: any) => ({
      id: d.publicId,
      title: d.title,
      status: d.status,
      submittedAt: d.submittedAt,
      targetCardCount: d.targetCardCount,
      deadline: d.deadline,
      creator: d.owner,
      cardCount: d._count.cards,
    }));
  });

  // ── Creator productivity stats ────────────────────────────────────────
  app.get("/content/creators", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const role = await getUserRole(userId);
    if (!role || !REVIEWER_ROLES.includes(role)) {
      return reply.status(403).send({ message: "Access denied." });
    }

    const creators = await prisma.user.findMany({
      where: { role: { in: ["CREATOR", "CONTENT_LEAD"] } } as any,
      select: {
        id: true,
        email: true,
        displayName: true,
        role: true,
        createdAt: true,
        decks: {
          select: {
            id: true,
            status: true,
            _count: { select: { cards: true } },
          },
        },
      } as any,
    });

    return (creators as any[]).map((c) => {
      const decks = c.decks ?? [];
      const approvedDecks = decks.filter((d: any) =>
        ["APPROVED", "PUBLISHED"].includes(d.status ?? "DRAFT")
      ).length;
      const rejectedDecks = decks.filter((d: any) => d.status === "REJECTED").length;
      const totalCards = decks.reduce((sum: number, d: any) => sum + (d._count?.cards ?? 0), 0);

      return {
        id: c.id,
        email: c.email,
        displayName: c.displayName,
        role: c.role,
        joinedAt: c.createdAt,
        deckCount: decks.length,
        approvedDecks,
        rejectedDecks,
        totalCards,
        approvalRate: decks.length > 0 ? Math.round((approvedDecks / decks.length) * 100) : 0,
      };
    });
  });

  // ── Admin: list all users ─────────────────────────────────────────────
  app.get("/admin/users", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const role = await getUserRole(userId);
    if (role !== "ADMIN") return reply.status(403).send({ message: "Admin only." });

    const users = await prisma.user.findMany({
      select: { id: true, email: true, displayName: true, role: true, createdAt: true } as any,
      orderBy: { createdAt: "desc" },
    });

    return users;
  });

  // ── Admin: set user role ──────────────────────────────────────────────
  const setRoleSchema = z.object({
    role: z.enum(["ADMIN", "CONTENT_LEAD", "CREATOR", "STUDENT"]),
  });

  app.put<{ Params: { userId: string } }>("/admin/users/:userId/role", async (req, reply) => {
    const requesterId = (req.user as any).sub as string;
    const requesterRole = await getUserRole(requesterId);
    if (requesterRole !== "ADMIN") return reply.status(403).send({ message: "Admin only." });

    const { userId: targetId } = req.params;
    const body = setRoleSchema.parse(req.body);

    const updated = await prisma.user.update({
      where: { id: targetId },
      data: { role: body.role } as any,
    });

    return { id: updated.id, email: updated.email, role: (updated as any).role };
  });
}
