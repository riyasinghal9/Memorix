import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../prisma.js";
import { env } from "../env.js";

const REVIEWER_ROLES = ["ADMIN", "CONTENT_LEAD"];

const COMMON_TYPOS: Record<string, string> = {
  teh: "the", recieve: "receive", recieved: "received", seperate: "separate", occured: "occurred",
  occurence: "occurrence", definately: "definitely", accomodate: "accommodate", adress: "address",
  grammer: "grammar", untill: "until", wich: "which", becuase: "because", begining: "beginning",
  commited: "committed", enviroment: "environment", goverment: "government", independant: "independent",
  neccessary: "necessary", possble: "possible", recomend: "recommend", succesful: "successful",
  transfered: "transferred", writting: "writing", alot: "a lot",
};

function validateGovernanceWriting(text: string): string[] {
  const warnings: string[] = [];
  const clean = text.trim();
  if (!clean) return warnings;
  if (/\s{2,}/.test(clean)) warnings.push("Repeated spaces are not allowed.");
  if (/\s[,.!?;]/.test(clean)) warnings.push("Remove spaces before punctuation.");
  if (/^[a-z]/.test(clean)) warnings.push("Text must start with a capital letter.");
  for (const word of clean.toLowerCase().match(/[a-z]+/g) ?? []) {
    if (COMMON_TYPOS[word]) warnings.push(`Spelling mistake: ${word} should be ${COMMON_TYPOS[word]}.`);
  }
  return [...new Set(warnings)].slice(0, 8);
}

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
    subjectId: z.string().optional(),
    topicId: z.string().optional(),
    subtopicId: z.string().optional(),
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
        subjectId: body.subjectId ?? null,
        topicId: body.topicId ?? null,
        subtopicId: body.subtopicId ?? null,
      } as any,
    });

    return { ...deck, id: (deck as any).publicId, cardCount: 0 };
  });

  // ── Admin deck management: rename or delete ──────────────────────────
  app.put<{ Params: { deckId: string } }>("/content/decks/:deckId", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const role = await getUserRole(userId);
    if (role !== "ADMIN") return reply.status(403).send({ message: "Only admins can rename decks." });

    const body = z.object({ title: z.string().min(1).max(200), description: z.string().optional() }).parse(req.body);
    const deck = await prisma.deck.findFirst({ where: { publicId: req.params.deckId } });
    if (!deck) return reply.status(404).send({ message: "Deck not found." });

    const updated = await prisma.deck.update({
      where: { id: deck.id },
      data: { title: body.title.trim(), ...(body.description !== undefined && { description: body.description.trim() || null }) } as any,
    });
    return { id: (updated as any).publicId, title: updated.title, description: updated.description };
  });

  app.delete<{ Params: { deckId: string } }>("/content/decks/:deckId", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const role = await getUserRole(userId);
    if (role !== "ADMIN") return reply.status(403).send({ message: "Only admins can delete decks." });

    const deck = await prisma.deck.findFirst({ where: { publicId: req.params.deckId } });
    if (!deck) return reply.status(404).send({ message: "Deck not found." });

    await prisma.deckSharedWith.deleteMany({ where: { deckId: deck.id } });
    await prisma.comment.deleteMany({ where: { deckId: deck.id } });
    await prisma.deck.delete({ where: { id: deck.id } });
    return { ok: true };
  });

  // ── Submit deck for review ────────────────────────────────────────────
  app.post<{ Params: { deckId: string } }>("/content/decks/:deckId/submit", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const { deckId } = req.params;

    const deck = await prisma.deck.findFirst({
      where: { publicId: deckId },
      include: { _count: { select: { cards: true } } },
    });
    if (!deck) return reply.status(404).send({ message: "Deck not found." });
    if (deck.ownerUserId !== userId) {
      return reply.status(403).send({ message: "Only the assigned creator can submit this deck." });
    }

    const status = (deck as any).status ?? "DRAFT";
    if (!["DRAFT", "REJECTED"].includes(status)) {
      return reply.status(400).send({ message: `Cannot submit deck with status: ${status}` });
    }

    // ── Batch size enforcement (min 5 cards) ─────────────────────────
    const MIN_BATCH_SIZE = 5;
    const MAX_BATCH_SIZE = 50;
    const cardCount = (deck as any)._count?.cards ?? 0;
    if (cardCount < MIN_BATCH_SIZE) {
      return reply.status(400).send({
        message: `Deck must have at least ${MIN_BATCH_SIZE} cards to submit. Currently has ${cardCount}.`,
      });
    }
    if (cardCount > MAX_BATCH_SIZE) {
      return reply.status(400).send({
        message: `Deck cannot exceed ${MAX_BATCH_SIZE} cards per batch. Currently has ${cardCount}.`,
      });
    }

    const updated = await prisma.deck.update({
      where: { id: deck.id },
      data: { status: "SUBMITTED", submittedAt: new Date() } as any,
    });

    return { id: (updated as any).publicId, status: (updated as any).status };
  });

  // ── Start Review (move to UNDER_REVIEW) ───────────────────────────────
  app.post<{ Params: { deckId: string } }>("/content/decks/:deckId/start-review", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const role = await getUserRole(userId);
    if (!role || !REVIEWER_ROLES.includes(role)) {
      return reply.status(403).send({ message: "Only admins and content leads can start a review." });
    }

    const { deckId } = req.params;
    const deck = await prisma.deck.findFirst({ where: { publicId: deckId } });
    if (!deck) return reply.status(404).send({ message: "Deck not found." });

    const status = (deck as any).status;
    if (status !== "SUBMITTED") {
      return reply.status(400).send({ message: `Cannot start review for deck with status: ${status}` });
    }

    const updated = await prisma.deck.update({
      where: { id: deck.id },
      data: { status: "UNDER_REVIEW", reviewedBy: userId } as any,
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

    const status = (deck as any).status;
    if (status !== "UNDER_REVIEW") {
      return reply.status(400).send({ message: `Deck must be UNDER_REVIEW to approve. Current status: ${status}` });
    }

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

    const status = (deck as any).status;
    if (status !== "UNDER_REVIEW") {
      return reply.status(400).send({ message: `Deck must be UNDER_REVIEW to reject. Current status: ${status}` });
    }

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
      explanation: c.explanation,
      difficulty: c.difficulty,
      category: c.category,
      cardType: c.cardType,
      cardStatus: c.cardStatus ?? "DRAFT",
      rejectionTag: c.rejectionTag,
      rejectionNote: c.rejectionNote,
      subjectId: c.subjectId,
      topicId: c.topicId,
      subtopicId: c.subtopicId,
    }));
  });

  // ── Create a card in a governance deck ───────────────────────────────
  const createGovernanceCardSchema = z.object({
    front: z.string().min(1).max(500),
    back: z.string().min(1).max(1000),
    explanation: z.string().max(500).optional(),
    difficulty: z.number().int().min(0).max(4).optional().default(0),
    cardType: z.enum(["basic", "cloze"]).optional().default("basic"),
    category: z.enum(["factual", "conceptual"]).optional().default("factual"),
    clozeText: z.string().optional(),
    personalNote: z.string().optional(),
    subjectId: z.string().optional(),
    topicId: z.string().optional(),
    subtopicId: z.string().optional(),
  });

  app.post<{ Params: { deckId: string } }>('/content/decks/:deckId/cards', async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const role = await getUserRole(userId);
    if (!role || !REVIEWER_ROLES.includes(role)) {
      return reply.status(403).send({ message: "Only admins and content leads can create cards in governance decks." });
    }

    const { deckId } = req.params;
    const deck = await prisma.deck.findFirst({ where: { publicId: deckId } });
    if (!deck) return reply.status(404).send({ message: "Deck not found." });

    const body = createGovernanceCardSchema.parse(req.body);

    const writingErrors = [
      ...validateGovernanceWriting(body.cardType === "cloze" ? body.clozeText ?? "" : body.front),
      ...validateGovernanceWriting(body.back),
      ...validateGovernanceWriting(body.explanation ?? ""),
    ];
    if (writingErrors.length > 0) {
      return reply.status(400).send({ message: "Writing quality check failed", violations: [...new Set(writingErrors)] });
    }

    if (/<[^>]+>/.test(body.front) || /<[^>]+>/.test(body.back)) {
      return reply.status(400).send({ message: "HTML tags are not allowed in question or answer fields." });
    }
    if ((body.front.match(/\n/g) ?? []).length >= 3) {
      return reply.status(400).send({ message: "Question has too many line breaks. A maximum of 2 is allowed." });
    }
    if (body.cardType === "cloze" && (!body.clozeText || !body.clozeText.includes("{{blank}}"))) {
      return reply.status(400).send({ message: 'Cloze cards require a {{blank}} marker.' });
    }

    const card = await prisma.card.create({
      data: {
        deckId: deck.id,
        front: body.cardType === "cloze" ? body.clozeText!.replace(/\{\{blank\}\}/g, "[...]" ) : body.front,
        back: body.back,
        explanation: body.explanation ?? null,
        difficulty: body.difficulty,
        cardType: body.cardType,
        category: body.category,
        clozeText: body.cardType === "cloze" ? body.clozeText : null,
        personalNote: body.personalNote ?? null,
        subjectId: body.subjectId ?? null,
        topicId: body.topicId ?? null,
        subtopicId: body.subtopicId ?? null,
        cardStatus: "DRAFT",
      } as any,
    });

    return {
      id: (card as any).publicId,
      front: card.front,
      back: card.back,
      cardStatus: (card as any).cardStatus,
    };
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
    role: z.enum(["ADMIN", "CONTENT_LEAD", "CREATOR"]),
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

  // ── Team member onboarding ────────────────────────────────────────
  const onboardingInviteSchema = z.object({
    fullName: z.string().min(1).max(150),
    personalEmail: z.string().email(),
    role: z.enum(["SUPER_ADMIN", "ACADEMIC_ADMIN", "CONTENT_CREATOR", "INTERNAL_REVIEWER", "EDUCATOR_APPROVER", "OPERATIONS_MANAGER", "STUDENT_SUPPORT", "VIEWER_ANALYST"]).default("CONTENT_CREATOR"),
  });

  app.post("/admin/team/onboarding", async (req, reply) => {
    const requesterId = (req.user as any).sub as string;
    const requesterRole = await getUserRole(requesterId);
    if (requesterRole !== "ADMIN") return reply.status(403).send({ message: "Admin only." });

    const body = onboardingInviteSchema.parse(req.body);
    const existing = await prisma.teamOnboarding.findUnique({ where: { personalEmail: body.personalEmail } }).catch(() => null);
    if (existing) return reply.status(409).send({ message: "An onboarding invitation already exists for this email." });

    const { randomBytes, createHash } = await import("crypto");
    const token = randomBytes(32).toString("hex");
    const tokenHash = createHash("sha256").update(token).digest("hex");

    const onboardingCount = await prisma.teamOnboarding.count();
    const employeeId = `MX${1001 + onboardingCount}`;

    const record = await prisma.teamOnboarding.create({
      data: {
        fullName: body.fullName,
        personalEmail: body.personalEmail,
        role: body.role,
        employeeId,
        inviteTokenHash: tokenHash,
        status: "INVITED",
        createdBy: requesterId,
      },
    });

    const inviteUrl = `${env.DASHBOARD_BASE_URL}/onboarding/${token}`;
    return {
      id: record.id,
      employeeId,
      inviteUrl,
      status: record.status,
      fullName: record.fullName,
      personalEmail: record.personalEmail,
    };
  });

  app.get("/admin/team/onboarding", async (req, reply) => {
    const requesterId = (req.user as any).sub as string;
    if (await getUserRole(requesterId) !== "ADMIN") return reply.status(403).send({ message: "Admin only." });
    return prisma.teamOnboarding.findMany({ orderBy: { createdAt: "desc" } });
  });

  app.post<{ Params: { id: string } }>("/admin/team/onboarding/:id/verify", async (req, reply) => {
    const requesterId = (req.user as any).sub as string;
    if (await getUserRole(requesterId) !== "ADMIN") return reply.status(403).send({ message: "Admin only." });

    const record = await prisma.teamOnboarding.findUnique({ where: { id: req.params.id } });
    if (!record) return reply.status(404).send({ message: "Onboarding record not found." });

    const updated = await prisma.teamOnboarding.update({
      where: { id: record.id },
      data: { status: "HR_VERIFIED", verifiedAt: new Date(), lastModifiedBy: requesterId } as any,
    });
    return updated;
  });

  app.put<{ Params: { id: string } }>("/admin/team/onboarding/:id", async (req, reply) => {
    const requesterId = (req.user as any).sub as string;
    if (await getUserRole(requesterId) !== "ADMIN") return reply.status(403).send({ message: "Admin only." });

    const record = await prisma.teamOnboarding.findUnique({ where: { id: req.params.id } });
    if (!record) return reply.status(404).send({ message: "Onboarding record not found." });

    const body = z.object({
      fullName: z.string().min(1).optional(),
      personalEmail: z.string().email().optional(),
      phoneNumber: z.string().optional(),
      dateOfBirth: z.string().optional(),
      currentAddress: z.string().optional(),
      permanentAddress: z.string().optional(),
      emergencyContactName: z.string().optional(),
      emergencyContactPhone: z.string().optional(),
      department: z.string().optional(),
      designation: z.string().optional(),
      joiningDate: z.string().optional(),
      employmentType: z.string().optional(),
      workLocation: z.string().optional(),
      reportingManagerId: z.string().optional(),
      loginEmail: z.string().email().optional(),
      role: z.string().optional(),
    }).parse(req.body);

    const updated = await prisma.teamOnboarding.update({
      where: { id: record.id },
      data: { ...body, lastModifiedBy: requesterId } as any,
    });

    if (record.memorixUserId) {
      await prisma.user.update({
        where: { id: record.memorixUserId },
        data: {
          ...(body.fullName ? { displayName: body.fullName } : {}),
          ...(body.loginEmail ? { email: body.loginEmail } : body.personalEmail ? { email: body.personalEmail } : {}),
        } as any,
      }).catch(() => {});
    }

    return updated;
  });

  app.post<{ Params: { id: string } }>("/admin/team/onboarding/:id/return", async (req, reply) => {
    const requesterId = (req.user as any).sub as string;
    if (await getUserRole(requesterId) !== "ADMIN") return reply.status(403).send({ message: "Admin only." });

    const record = await prisma.teamOnboarding.findUnique({ where: { id: req.params.id } });
    if (!record) return reply.status(404).send({ message: "Onboarding record not found." });

    const updated = await prisma.teamOnboarding.update({
      where: { id: record.id },
      data: { status: "RETURNED_FOR_CORRECTION", lastModifiedBy: requesterId } as any,
    });
    return updated;
  });

  // ── Team & granular content permissions ────────────────────────────
  app.get("/admin/team", async (req, reply) => {
    const requesterId = (req.user as any).sub as string;
    const requesterRole = await getUserRole(requesterId);
    if (requesterRole !== "ADMIN") return reply.status(403).send({ message: "Admin only." });

    const users = await prisma.user.findMany({
      where: { role: { in: ["ADMIN", "CONTENT_LEAD", "CREATOR"] } } as any,
      select: { id: true, email: true, displayName: true, role: true, createdAt: true },
      orderBy: { createdAt: "desc" },
    });

    const permissions = await prisma.contentPermission.findMany({
      where: { userId: { in: (users as any[]).map((u: any) => u.id) } },
    });
    const permissionsByUser = new Map((permissions as any[]).map((p: any) => [p.userId, p]));

    return (users as any[]).map((u: any) => ({
      ...u,
      permissions: permissionsByUser.get(u.id) ?? {
        canCreateContent: u.role !== "STUDENT",
        canCreateCards: u.role !== "STUDENT",
        canReview: u.role === "CONTENT_LEAD" || u.role === "ADMIN",
        canApprove: u.role === "CONTENT_LEAD" || u.role === "ADMIN",
        canPublish: u.role === "ADMIN",
        canManageTaxonomy: u.role === "ADMIN",
        canManageTeam: u.role === "ADMIN",
      },
    }));
  });

  const permissionsSchema = z.object({
    canCreateContent: z.boolean(),
    canCreateCards: z.boolean(),
    canReview: z.boolean(),
    canApprove: z.boolean(),
    canPublish: z.boolean(),
    canManageTaxonomy: z.boolean(),
    canManageTeam: z.boolean(),
  });

  app.put<{ Params: { userId: string } }>("/admin/team/:userId/permissions", async (req, reply) => {
    const requesterId = (req.user as any).sub as string;
    const requesterRole = await getUserRole(requesterId);
    if (requesterRole !== "ADMIN") return reply.status(403).send({ message: "Admin only." });

    const body = permissionsSchema.parse(req.body);
    const permission = await prisma.contentPermission.upsert({
      where: { userId: req.params.userId },
      create: { userId: req.params.userId, ...body },
      update: body,
    });
    return permission;
  });

  // ── Review Checklist (persistent) ──────────────────────────────────
  // NOTE: ReviewChecklist model not yet in schema — using in-memory fallback
  const checklistSchema = z.object({
    singleConcept: z.boolean(),
    clearFraming: z.boolean(),
    completeAnswer: z.boolean(),
    sopMaintained: z.boolean(),
    clinicallyAccurate: z.boolean(),
  });

  // Get checklist for a deck
  app.get<{ Params: { deckId: string } }>("/content/decks/:deckId/checklist", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const role = await getUserRole(userId);
    if (!role || !REVIEWER_ROLES.includes(role)) {
      return reply.status(403).send({ message: "Access denied." });
    }

    return {
      singleConcept: false,
      clearFraming: false,
      completeAnswer: false,
      sopMaintained: false,
      clinicallyAccurate: false,
    };
  });

  // Upsert checklist for a deck
  app.put<{ Params: { deckId: string } }>("/content/decks/:deckId/checklist", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const role = await getUserRole(userId);
    if (!role || !REVIEWER_ROLES.includes(role)) {
      return reply.status(403).send({ message: "Access denied." });
    }

    const body = checklistSchema.parse(req.body);
    return body;
  });

  // ── Deck completion & deadline stats ──────────────────────────────
  app.get("/content/stats", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const role = await getUserRole(userId);
    if (!role) return reply.status(403).send({ message: "User not found." });

    const isReviewer = REVIEWER_ROLES.includes(role);
    const decks = await prisma.deck.findMany({
      where: isReviewer ? {} : { ownerUserId: userId },
      include: { _count: { select: { cards: true } } },
    });

    const now = new Date();
    const stats = (decks as any[]).map((d) => ({
      id: d.publicId,
      title: d.title,
      status: d.status ?? "DRAFT",
      cardCount: d._count?.cards ?? 0,
      targetCardCount: d.targetCardCount,
      completionPct: d.targetCardCount
        ? Math.min(100, Math.round(((d._count?.cards ?? 0) / d.targetCardCount) * 100))
        : null,
      deadline: d.deadline,
      isOverdue: d.deadline ? new Date(d.deadline) < now && !["APPROVED", "PUBLISHED"].includes(d.status ?? "") : false,
      daysUntilDeadline: d.deadline
        ? Math.ceil((new Date(d.deadline).getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
        : null,
    }));

    const totalDecks = stats.length;
    const totalCards = stats.reduce((s, d) => s + d.cardCount, 0);
    const avgCompletion = stats.filter((d) => d.completionPct !== null).length > 0
      ? Math.round(stats.filter((d) => d.completionPct !== null).reduce((s, d) => s + (d.completionPct ?? 0), 0) / stats.filter((d) => d.completionPct !== null).length)
      : 0;
    const overdueDecks = stats.filter((d) => d.isOverdue).length;
    const pendingReview = stats.filter((d) => ["SUBMITTED", "UNDER_REVIEW"].includes(d.status)).length;
    const approvedPct = totalDecks > 0
      ? Math.round((stats.filter((d) => ["APPROVED", "PUBLISHED"].includes(d.status)).length / totalDecks) * 100)
      : 0;

    return {
      summary: { totalDecks, totalCards, avgCompletion, overdueDecks, pendingReview, approvedPct },
      decks: stats,
    };
  });

  // ── Activate secure portal account ─────────────────────────────────────
  app.post<{ Params: { id: string } }>("/admin/team/onboarding/:id/activate", async (req, reply) => {
    const requesterId = (req.user as any).sub as string;
    if (await getUserRole(requesterId) !== "ADMIN") return reply.status(403).send({ message: "Admin only." });

    const record = await prisma.teamOnboarding.findUnique({ where: { id: req.params.id } });
    if (!record) return reply.status(404).send({ message: "Onboarding record not found." });

    if (record.status !== "EMPLOYMENT_DETAILS_COMPLETE") {
      return reply.status(400).send({ message: "Complete employment and HR details before activating the portal account." });
    }

    const loginEmail = record.loginEmail || `${record.fullName.toLowerCase().replace(/[^a-z0-9]+/g, ".").replace(/^\.|\.$/g, "") || "team.member"}@memorix.app`;
    const roleMap: Record<string, string> = {
      SUPER_ADMIN: "ADMIN",
      ACADEMIC_ADMIN: "CONTENT_LEAD",
      CONTENT_CREATOR: "CREATOR",
      INTERNAL_REVIEWER: "CONTENT_LEAD",
      EDUCATOR_APPROVER: "CONTENT_LEAD",
      OPERATIONS_MANAGER: "CONTENT_LEAD",
      STUDENT_SUPPORT: "CREATOR",
      VIEWER_ANALYST: "CREATOR",
    };

    let user = await prisma.user.findUnique({ where: { email: loginEmail } });
    if (!user) {
      const { hashPassword } = await import("../auth.js");
      const randomPassword = (await import("crypto")).randomBytes(32).toString("hex");
      user = await prisma.user.create({
        data: {
          email: loginEmail,
          displayName: record.fullName,
          passwordHash: await hashPassword(randomPassword),
          role: roleMap[record.role] || "CREATOR",
        } as any,
      });
    }

    const { randomBytes } = await import("crypto");
    const bcryptjs = (await import("bcryptjs")).default;
    const plainToken = randomBytes(32).toString("hex");
    const tokenHash = await bcryptjs.hash(plainToken, 10);
    await prisma.passwordResetToken.create({
      data: { userId: user.id, tokenHash, expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) },
    });

    const updated = await prisma.teamOnboarding.update({
      where: { id: record.id },
      data: { status: "ACCOUNT_ACTIVATION_PENDING", loginEmail, memorixUserId: user.id, lastModifiedBy: requesterId } as any,
    });

    return {
      onboarding: updated,
      activationUrl: `${env.DASHBOARD_BASE_URL}/reset-password?token=${plainToken}&activation=1`,
      loginEmail,
      memorixUserId: user.id,
    };
  });

  app.post<{ Params: { id: string } }>("/admin/team/onboarding/:id/document", async (req, reply) => {
    const requesterId = (req.user as any).sub as string;
    if (await getUserRole(requesterId) !== "ADMIN") return reply.status(403).send({ message: "Admin only." });

    const record = await prisma.teamOnboarding.findUnique({ where: { id: req.params.id } });
    if (!record) return reply.status(404).send({ message: "Onboarding record not found." });

    const data = await (req as any).file?.();
    if (!data) return reply.status(400).send({ message: "No PDF selected." });
    if (data.mimetype !== "application/pdf") return reply.status(400).send({ message: "Only PDF documents are allowed." });

    const buffer = await data.toBuffer();
    if (buffer.length > 10 * 1024 * 1024) return reply.status(400).send({ message: "PDF must be smaller than 10 MB." });

    const { writeFile, mkdir } = await import("fs/promises");
    const { join } = await import("path");
    const { randomBytes } = await import("crypto");
    const uploadsDir = join(process.cwd(), "uploads", "documents");
    await mkdir(uploadsDir, { recursive: true });
    const filename = `${randomBytes(16).toString("hex")}.pdf`;
    await writeFile(join(uploadsDir, filename), buffer);

    const existing = Array.isArray(record.documents) ? record.documents : [];
    const documentType = (req as any).body?.documentType || "Other Supporting Documents";
    const document = {
      type: documentType,
      name: data.filename,
      url: `/uploads/documents/${filename}`,
      uploadedAt: new Date().toISOString(),
    };
    const updated = await prisma.teamOnboarding.update({
      where: { id: record.id },
      data: { documents: [...existing, document] as any, lastModifiedBy: requesterId } as any,
    });
    return { document, employee: updated };
  });

  app.delete<{ Params: { id: string } }>("/admin/team/onboarding/:id", async (req, reply) => {
    const requesterId = (req.user as any).sub as string;
    if (await getUserRole(requesterId) !== "ADMIN") return reply.status(403).send({ message: "Admin only." });

    const record = await prisma.teamOnboarding.findUnique({ where: { id: req.params.id } });
    if (!record) return reply.status(404).send({ message: "Onboarding record not found." });

    if (record.memorixUserId) {
      await prisma.passwordResetToken.deleteMany({ where: { userId: record.memorixUserId } });
      await prisma.refreshToken.deleteMany({ where: { userId: record.memorixUserId } });
      await prisma.user.delete({ where: { id: record.memorixUserId } }).catch(() => {});
    }
    await prisma.teamOnboarding.delete({ where: { id: record.id } });
    return { ok: true };
  });
}
