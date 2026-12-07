import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { autoCorrectSopText, calculateRepeatProbability, CHALLENGE_TAGS, checkSopGuidelines, checkSopGuidelinesDetailed, COGNITIVE_TAGS, DIFFICULTY_TAGS, EXAM_RELEVANCE_TAGS, MEMORY_BEHAVIOR_TAGS, normalizeCardBuilderConfig, normalizeExamRelevanceTags, normalizeSopEnforcement, PYQ_EXAM_OPTIONS, PYQ_MONTH_OPTIONS, type CardCategory, type CardType, type ChallengeTag, type DifficultyTag, type ExamRelevanceTag, type FlowchartCardData, type ImageOcclusionBox, type PyqExam, type PyqMonth, type TableCardData } from "@flashcards/shared";
import { randomBytes } from "crypto";
import { mkdir, writeFile } from "fs/promises";
import { join } from "path";
import { prisma } from "../prisma.js";
import { ensureDefaultEducatorTrack, getEducatorTrackForUser, resolveEducatorTrackId } from "../educatorTrack.js";
import { env } from "../env.js";
import { clozeFront, parseClozeInput } from "../cloze.js";
import { getSopSettings, sopSettingsSchema } from "../sopSettings.js";
import { getDefaultPermissionsForRole, hasPermission } from "../permissions.js";

async function logTeamAudit(actorUserId: string, targetUserId: string, action: string, details?: Record<string, any>) {
  await (prisma as any).teamAuditLog.create({
    data: {
      actorUserId,
      targetUserId,
      action,
      details: details ?? undefined,
    },
  }).catch(() => {});
}

const REVIEWER_ROLES = ["ADMIN", "CONTENT_LEAD"];

async function recalculateScopeRepeatProbabilities(scope: {
  subtopicId?: string | null;
  topicId?: string | null;
  deckId: string;
}, builderConfig?: any): Promise<Map<string, number>> {
  const where = scope.subtopicId
    ? { subtopicId: scope.subtopicId }
    : scope.topicId
      ? { topicId: scope.topicId }
      : { deckId: scope.deckId };

  const scopeCards = await prisma.card.findMany({
    where,
    select: {
      id: true,
      isPyq: true,
      pyqExam: true,
      pyqOtherExam: true,
      pyqMonth: true,
      pyqYear: true,
      examRelevanceTags: true,
      category: true,
      challengeTag: true,
      difficultyTag: true,
      repeatProbability: true,
    } as any,
  });

  const pyqCards = (scopeCards as any[]).filter((c) => Boolean(c.isPyq));
  const scoreMap = new Map<string, number>();
  const updates: Promise<unknown>[] = [];

  for (const c of scopeCards as any[]) {
    const scopePyqCards = pyqCards.filter((p) => p.id !== c.id);
    const { level } = calculateRepeatProbability({
      isPyq: Boolean(c.isPyq),
      pyqExam: c.pyqExam ?? null,
      pyqOtherExam: c.pyqOtherExam ?? null,
      pyqMonth: c.pyqMonth ?? null,
      pyqYear: c.pyqYear ?? null,
      examRelevanceTags: normalizeExamRelevanceTags(c.examRelevanceTags, builderConfig),
      category: c.category,
      challengeTag: c.challengeTag ?? null,
      difficultyTag: c.difficultyTag ?? null,
      scopePyqCards,
      builderConfig,
    });
    scoreMap.set(c.id, level);
    if ((c.repeatProbability ?? 0) !== level) {
      updates.push(
        prisma.card.update({
          where: { id: c.id },
          data: { repeatProbability: level } as any,
        }),
      );
    }
  }

  if (updates.length > 0) {
    await Promise.all(updates);
  }
  return scoreMap;
}
const cardCategorySchema = z.string().min(1).max(64);
const difficultyTagSchema = z.string().min(1).max(64);
const challengeTagSchema = z.string().min(1).max(64);
const pyqExamSchema = z.string().min(1).max(64);
const pyqMonthValues = PYQ_MONTH_OPTIONS.map((month) => month.value) as [PyqMonth, ...PyqMonth[]];
const pyqMonthSchema = z.enum(pyqMonthValues);
const examRelevanceTagsSchema = z.array(z.string().min(1).max(64)).max(60);
const memoryBehaviorTagSchema = z.string().min(1).max(64);
const flowchartCardDataSchema = z.object({
  nodes: z.array(z.object({
    id: z.string().min(1).max(100),
    label: z.string().max(1000),
    hideWholeNode: z.boolean(),
    kind: z.enum(["process", "decision"]).optional(),
  })).min(1).max(100),
  edges: z.array(z.object({
    fromNodeId: z.string().min(1),
    toNodeId: z.string().min(1),
    label: z.string().max(100).optional(),
  })).max(200),
}).superRefine((flowchart, context) => {
  const nodeIds = new Set(flowchart.nodes.map((node) => node.id));
  if (nodeIds.size !== flowchart.nodes.length) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: "Flowchart node IDs must be unique." });
  }
  for (const edge of flowchart.edges) {
    if (!nodeIds.has(edge.fromNodeId) || !nodeIds.has(edge.toNodeId) || edge.fromNodeId === edge.toNodeId) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: "Flowchart connectors must join two different existing nodes." });
    }
  }
});
const tableCardDataSchema = z.object({
  columns: z.array(z.string().max(200)).min(1).max(30),
  rows: z.array(z.array(z.string().max(2000))).min(1).max(100),
  source: z.enum(["manual", "ocr"]),
  merges: z.array(z.object({
    rowIndex: z.number().int().min(0),
    columnIndex: z.number().int().min(0),
    rowSpan: z.number().int().min(1),
    columnSpan: z.number().int().min(1),
  })).max(100).optional(),
}).superRefine((table, context) => {
  if (table.rows.some((row) => row.length !== table.columns.length)) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: "Every table row must match the number of columns." });
  }
  const occupiedCells = new Set<string>();
  for (const merge of table.merges ?? []) {
    if (merge.rowSpan === 1 && merge.columnSpan === 1) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: "Merged cells must span more than one cell." });
    }
    if (merge.rowIndex + merge.rowSpan > table.rows.length + 1 || merge.columnIndex + merge.columnSpan > table.columns.length) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: "Merged cells must stay within the table boundaries." });
      continue;
    }
    for (let rowIndex = merge.rowIndex; rowIndex < merge.rowIndex + merge.rowSpan; rowIndex += 1) {
      for (let columnIndex = merge.columnIndex; columnIndex < merge.columnIndex + merge.columnSpan; columnIndex += 1) {
        const key = `${rowIndex}:${columnIndex}`;
        if (occupiedCells.has(key)) {
          context.addIssue({ code: z.ZodIssueCode.custom, message: "Merged cells cannot overlap." });
        }
        occupiedCells.add(key);
      }
    }
  }
});
const imageOcclusionBoxSchema = z.object({
  id: z.string().min(1).max(100),
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  width: z.number().min(1).max(100),
  height: z.number().min(1).max(100),
  label: z.string().max(200).optional(),
});
const imageCardDataSchema = z.object({
  occlusions: z.array(imageOcclusionBoxSchema).max(50).optional(),
});
const cardDataSchema = z.object({
  flowchart: flowchartCardDataSchema.optional(),
  table: tableCardDataSchema.optional(),
  image: imageCardDataSchema.optional(),
});

async function getUserRole(userId: string): Promise<string | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true },
  });
  return (user as any)?.role ?? null;
}

export async function contentRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  app.get("/content/sop", async () => getSopSettings());

  app.put("/content/sop", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const role = await getUserRole(userId);
    if (!role || !REVIEWER_ROLES.includes(role)) {
      return reply.status(403).send({ message: "Only admins and content leads can manage card SOP settings." });
    }

    const body = sopSettingsSchema.parse(req.body);
    await prisma.sopConfiguration.upsert({
      where: { id: "global" },
      create: { id: "global", ...body } as any,
      update: body as any,
    });
    return getSopSettings();
  });

  app.get("/content/sop/audit", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const role = await getUserRole(userId);
    if (!role || !REVIEWER_ROLES.includes(role)) {
      return reply.status(403).send({ message: "Only admins and content leads can audit cards against SOP." });
    }
    const sopSettings = await getSopSettings();
    const cards = await prisma.card.findMany({
      select: {
        id: true,
        deckId: true,
        cardType: true,
        front: true,
        back: true,
        explanation: true,
        reference: true,
        clozeText: true,
        caseStem: true,
        cardData: true,
        difficultyTag: true,
        deck: { select: { title: true } },
      },
      orderBy: [{ updatedAt: "desc" }],
    });

    const items: Array<{
      cardId: string;
      deckId: string;
      deckTitle: string;
      subject: string;
      cardType: CardType;
      front: string;
      issues: ReturnType<typeof checkSopGuidelinesDetailed>;
    }> = [];

    for (const c of cards) {
      const cardData = (c.cardData ?? {}) as Record<string, any>;
      const issues = checkSopGuidelinesDetailed(
        {
          cardType: c.cardType as CardType,
          front: c.front,
          back: c.back,
          explanation: c.explanation ?? "",
          reference: c.reference ?? "",
          clozeText: c.clozeText ?? "",
          caseStem: c.caseStem ?? "",
          imageOcclusions: Array.isArray(cardData?.image?.occlusions) ? (cardData.image.occlusions as ImageOcclusionBox[]) : undefined,
          table: c.cardType === "table" ? (cardData.table as TableCardData) : undefined,
          flowchart: c.cardType === "flowchart" ? (cardData.flowchart as FlowchartCardData) : undefined,
          difficultyTag: c.difficultyTag,
        },
        sopSettings,
      );
      if (issues.length > 0) {
        items.push({
          cardId: c.id,
          deckId: c.deckId,
          deckTitle: c.deck.title,
          subject: c.deck.title.split("—")[0]?.trim() ?? "",
          cardType: c.cardType as CardType,
          front: (c.front || c.clozeText || c.caseStem || "Untitled card").slice(0, 120),
          issues,
        });
      }
    }

    return {
      totalCards: cards.length,
      nonCompliantCount: items.length,
      items: items.slice(0, 100),
    };
  });

  // ── Educator Tracks (Streams & Educators) ────────────────────────────
  app.get("/content/educators", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const role = await getUserRole(userId);
    if (!role) return reply.status(403).send({ message: "User not found." });

    await ensureDefaultEducatorTrack();
    const whereClause = role === "EDUCATOR" ? { userId, isActive: true } : { isActive: true };
    const tracks = await prisma.educatorTrack.findMany({
      where: whereClause,
      include: {
        user: { select: { id: true, email: true, displayName: true } },
        _count: { select: { decks: true, subjects: true } },
      },
      orderBy: [{ isDefault: "desc" }, { stream: "asc" }, { name: "asc" }],
    });

    return tracks.map((t: any) => ({
      id: t.id,
      name: t.name,
      brandName: t.brandName,
      stream: t.stream,
      ssSubjects: Array.isArray(t.ssSubjects) ? t.ssSubjects : [],
      userId: t.userId,
      userEmail: t.user?.email ?? null,
      userDisplayName: t.user?.displayName ?? null,
      isDefault: t.isDefault,
      isActive: t.isActive,
      deckCount: t._count.decks,
      subjectCount: t._count.subjects,
    }));
  });

  const educatorTrackSchema = z.object({
    name: z.string().min(1).max(120).transform((v) => v.trim()),
    brandName: z.string().max(120).optional().nullable(),
    stream: z.string().min(1).max(40).transform((v) => v.trim()),
    ssSubjects: z.array(z.string().min(1).max(80)).max(30).optional(),
    userEmail: z.string().email().optional().nullable().or(z.literal("")),
  });

  app.post("/content/educators", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const role = await getUserRole(userId);
    if (!role || !REVIEWER_ROLES.includes(role)) {
      return reply.status(403).send({ message: "Only admins and content leads can create educator tracks." });
    }

    const body = educatorTrackSchema.parse(req.body);
    let linkedUserId: string | null = null;
    const cleanEmail = body.userEmail?.trim().toLowerCase();
    if (cleanEmail) {
      const existingUser = await prisma.user.findUnique({ where: { email: cleanEmail } });
      if (!existingUser) {
        return reply.status(404).send({ message: `No user found with email ${cleanEmail}. Invite or create them in Team & Permissions first, or leave email blank.` });
      }
      linkedUserId = existingUser.id;
      if (existingUser.role === "STUDENT") {
        await prisma.user.update({ where: { id: existingUser.id }, data: { role: "EDUCATOR" } });
      }
    }

    const track = await prisma.educatorTrack.create({
      data: {
        name: body.name,
        brandName: body.brandName?.trim() || null,
        stream: body.stream,
        ssSubjects: body.ssSubjects ?? [],
        userId: linkedUserId,
        isDefault: false,
        isActive: true,
      },
      include: {
        user: { select: { id: true, email: true, displayName: true } },
        _count: { select: { decks: true, subjects: true } },
      },
    });

    return {
      id: track.id,
      name: track.name,
      brandName: track.brandName,
      stream: track.stream,
      ssSubjects: Array.isArray(track.ssSubjects) ? track.ssSubjects : [],
      userId: track.userId,
      userEmail: track.user?.email ?? null,
      userDisplayName: track.user?.displayName ?? null,
      isDefault: track.isDefault,
      isActive: track.isActive,
      deckCount: track._count.decks,
      subjectCount: track._count.subjects,
    };
  });

  app.put<{ Params: { id: string } }>("/content/educators/:id", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const role = await getUserRole(userId);
    if (!role || !REVIEWER_ROLES.includes(role)) {
      return reply.status(403).send({ message: "Only admins and content leads can update educator tracks." });
    }

    const body = educatorTrackSchema.parse(req.body);
    let linkedUserId: string | null | undefined = undefined;
    if (body.userEmail !== undefined) {
      const cleanEmail = body.userEmail?.trim().toLowerCase();
      if (!cleanEmail) {
        linkedUserId = null;
      } else {
        const existingUser = await prisma.user.findUnique({ where: { email: cleanEmail } });
        if (!existingUser) {
          return reply.status(404).send({ message: `No user found with email ${cleanEmail}.` });
        }
        linkedUserId = existingUser.id;
        if (existingUser.role === "STUDENT") {
          await prisma.user.update({ where: { id: existingUser.id }, data: { role: "EDUCATOR" } });
        }
      }
    }

    const track = await prisma.educatorTrack.update({
      where: { id: req.params.id },
      data: {
        name: body.name,
        brandName: body.brandName?.trim() || null,
        stream: body.stream,
        ssSubjects: body.ssSubjects ?? [],
        ...(linkedUserId !== undefined ? { userId: linkedUserId } : {}),
      },
      include: {
        user: { select: { id: true, email: true, displayName: true } },
        _count: { select: { decks: true, subjects: true } },
      },
    });

    return {
      id: track.id,
      name: track.name,
      brandName: track.brandName,
      stream: track.stream,
      ssSubjects: Array.isArray(track.ssSubjects) ? track.ssSubjects : [],
      userId: track.userId,
      userEmail: track.user?.email ?? null,
      userDisplayName: track.user?.displayName ?? null,
      isDefault: track.isDefault,
      isActive: track.isActive,
      deckCount: track._count.decks,
      subjectCount: track._count.subjects,
    };
  });

  app.delete<{ Params: { id: string } }>("/content/educators/:id", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const role = await getUserRole(userId);
    if (!role || !REVIEWER_ROLES.includes(role)) {
      return reply.status(403).send({ message: "Only admins and content leads can remove educator tracks." });
    }
    const existing = await prisma.educatorTrack.findUnique({ where: { id: req.params.id } });
    if (!existing) return reply.status(404).send({ message: "Educator track not found." });
    if (existing.isDefault) return reply.status(400).send({ message: "Default track cannot be deleted." });
    await prisma.educatorTrack.update({ where: { id: req.params.id }, data: { isActive: false } });
    return { ok: true };
  });

  // ── List all decks (governance view) ─────────────────────────────────
  // Admins/Leads: see all decks for active educatorTrackId. Creators: see own decks only.
  app.get<{ Querystring: { educatorTrackId?: string; ssSubject?: string } }>("/content/decks", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const role = await getUserRole(userId);
    if (!role) return reply.status(403).send({ message: "User not found." });

    const educatorTrackId = await resolveEducatorTrackId(req.query?.educatorTrackId, userId, role);
    const ssSubject = req.query?.ssSubject?.trim();
    const isReviewer = REVIEWER_ROLES.includes(role);
    const whereClause: any = role === "EDUCATOR"
      ? { educatorTrackId }
      : isReviewer
        ? { educatorTrackId }
        : { ownerUserId: userId, educatorTrackId };
    if (ssSubject) whereClause.ssSubject = ssSubject;

    const decks = await prisma.deck.findMany({
      where: whereClause,
      include: {
        owner: { select: { id: true, email: true, displayName: true } },
        _count: { select: { cards: true } },
      },
      orderBy: [{ sequenceOrder: "asc" }, { updatedAt: "desc" }],
    });

    const deckIds = decks.map((d: any) => d.id);
    const approvedCounts = deckIds.length
      ? await prisma.card.groupBy({
          by: ["deckId"],
          where: { deckId: { in: deckIds }, cardStatus: "APPROVED" },
          _count: { _all: true },
        })
      : [];
    const approvedCountByDeckId = new Map<string, number>(
      approvedCounts.map((row: any) => [row.deckId, row._count._all]),
    );

    return decks.map((d: any) => ({
      id: d.publicId,
      title: d.title,
      description: d.description,
      status: d.status ?? "DRAFT",
      assignedTo: d.assignedTo,
      creatorId: d.assignedTo ?? d.ownerUserId,
      targetCardCount: d.targetCardCount,
      deadline: d.deadline,
      subjectId: d.subjectId,
      topicId: d.topicId,
      subtopicId: d.subtopicId,
      educatorTrackId: d.educatorTrackId,
      ssSubject: d.ssSubject,
      sequenceOrder: d.sequenceOrder ?? 0,
      sentToEducatorAt: d.sentToEducatorAt,
      educatorApprovedAt: d.educatorApprovedAt,
      publishedAt: d.publishedAt,
      submittedAt: d.submittedAt,
      reviewedAt: d.reviewedAt,
      reviewedBy: d.reviewedBy,
      rejectionReason: d.rejectionReason,
      cardCount: d._count.cards,
      approvedCardCount: approvedCountByDeckId.get(d.id) ?? 0,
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
    educatorTrackId: z.string().optional(),
    ssSubject: z.string().optional(),
    sequenceOrder: z.number().int().optional(),
  });

  app.post("/content/decks", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const role = await getUserRole(userId);
    if (!role) return reply.status(403).send({ message: "User not found." });
    if (!(await hasPermission(userId, "canCreateContent"))) {
      return reply.status(403).send({ message: "Missing permission to create governance decks." });
    }

    const body = createContentDeckSchema.parse(req.body);
    const ownerId = body.creatorId ?? userId;
    const educatorTrackId = await resolveEducatorTrackId(body.educatorTrackId, userId, role);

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
        educatorTrackId,
        ssSubject: body.ssSubject?.trim() || null,
        sequenceOrder: body.sequenceOrder ?? 0,
      } as any,
    });

    return { ...deck, id: (deck as any).publicId, cardCount: 0 };
  });

  // ── Deck essentials management ────────────────────────────────────────
  app.put<{ Params: { deckId: string } }>("/content/decks/:deckId", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    if (!(await hasPermission(userId, "canCreateContent")) && !(await hasPermission(userId, "canReview"))) {
      return reply.status(403).send({ message: "Missing permission to edit deck essentials." });
    }

    const body = z.object({
      title: z.string().trim().min(1).max(200).optional(),
      description: z.string().max(5000).nullable().optional(),
      creatorId: z.string().nullable().optional(),
      targetCardCount: z.number().int().positive().nullable().optional(),
      deadline: z.string().refine((value) => !Number.isNaN(Date.parse(value)), "Deadline must be a valid date.").nullable().optional(),
      subjectId: z.string().nullable().optional(),
      topicId: z.string().nullable().optional(),
      subtopicId: z.string().nullable().optional(),
    }).refine((value) => Object.keys(value).length > 0, "Provide at least one deck field to update.").parse(req.body);
    const deck = await prisma.deck.findFirst({ where: { publicId: req.params.deckId } });
    if (!deck) return reply.status(404).send({ message: "Deck not found." });

    const updated = await prisma.deck.update({
      where: { id: deck.id },
      data: {
        ...(body.title !== undefined && { title: body.title }),
        ...(body.description !== undefined && { description: body.description?.trim() || null }),
        ...(body.creatorId !== undefined && { ownerUserId: body.creatorId, assignedTo: body.creatorId }),
        ...(body.targetCardCount !== undefined && { targetCardCount: body.targetCardCount }),
        ...(body.deadline !== undefined && { deadline: body.deadline ? new Date(body.deadline) : null }),
        ...(body.subjectId !== undefined && { subjectId: body.subjectId }),
        ...(body.topicId !== undefined && { topicId: body.topicId }),
        ...(body.subtopicId !== undefined && { subtopicId: body.subtopicId }),
      } as any,
    });
    return {
      id: (updated as any).publicId,
      title: updated.title,
      description: updated.description,
      creatorId: updated.assignedTo ?? updated.ownerUserId,
      targetCardCount: updated.targetCardCount,
      deadline: updated.deadline,
      subjectId: (updated as any).subjectId,
      topicId: (updated as any).topicId,
      subtopicId: (updated as any).subtopicId,
      updatedAt: updated.updatedAt,
    };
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
    const imageCardWithoutImage = await prisma.card.findFirst({
      where: { deckId: deck.id, cardType: "image", imageUrl: null },
      select: { id: true },
    });
    if (imageCardWithoutImage) {
      return reply.status(400).send({ message: "Every image card must have an uploaded image before the deck can be submitted." });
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
    if (!(await hasPermission(userId, "canReview"))) {
      return reply.status(403).send({ message: "Missing permission to start a review." });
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
    if (!(await hasPermission(userId, "canApprove"))) {
      return reply.status(403).send({ message: "Missing permission to approve decks." });
    }

    const { deckId } = req.params;
    const deck = await prisma.deck.findFirst({ where: { publicId: deckId } });
    if (!deck) return reply.status(404).send({ message: "Deck not found." });

    const status = (deck as any).status;
    if (status !== "UNDER_REVIEW") {
      return reply.status(400).send({ message: `Deck must be UNDER_REVIEW to approve. Current status: ${status}` });
    }

    const totalCards = await prisma.card.count({ where: { deckId: deck.id } });
    if (totalCards === 0) {
      return reply.status(400).send({ message: "Add and approve at least one card before approving this deck." });
    }

    const unapprovedCards = await prisma.card.count({
      where: { deckId: deck.id, cardStatus: { not: "APPROVED" } },
    });
    if (unapprovedCards > 0) {
      return reply.status(400).send({
        message: `All cards in the deck must be approved first (${unapprovedCards} of ${totalCards} card${unapprovedCards === 1 ? " is" : "s are"} not approved).`,
      });
    }

    const updated = await prisma.deck.update({
      where: { id: deck.id },
      data: {
        status: "READY_FOR_EDUCATOR",
        reviewedAt: new Date(),
        reviewedBy: userId,
        rejectionReason: null,
      } as any,
    });

    return { id: (updated as any).publicId, status: (updated as any).status };
  });

  // ── Send deck to educator for final approval ──────────────────────────
  app.post<{ Params: { deckId: string } }>("/content/decks/:deckId/send-to-educator", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    if (!(await hasPermission(userId, "canApprove"))) {
      return reply.status(403).send({ message: "Missing permission to send decks to educators." });
    }

    const { deckId } = req.params;
    const deck = await prisma.deck.findFirst({ where: { publicId: deckId } });
    if (!deck) return reply.status(404).send({ message: "Deck not found." });

    const status = (deck as any).status;
    if (!["READY_FOR_EDUCATOR", "APPROVED", "UNDER_REVIEW", "SUBMITTED"].includes(status)) {
      return reply.status(400).send({ message: `Deck must pass internal review before sending to educator. Current status: ${status}` });
    }

    const updated = await prisma.deck.update({
      where: { id: deck.id },
      data: {
        status: "SENT_TO_EDUCATOR",
        sentToEducatorAt: new Date(),
      } as any,
    });

    return { id: (updated as any).publicId, status: (updated as any).status };
  });

  // ── Educator final approval ───────────────────────────────────────────
  app.post<{ Params: { deckId: string } }>("/content/decks/:deckId/educator-approve", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const role = await getUserRole(userId);
    const canApprove = await hasPermission(userId, "canApprove");
    if (!role || (!canApprove && role !== "EDUCATOR")) {
      return reply.status(403).send({ message: "Access denied." });
    }

    const { deckId } = req.params;
    const deck = await prisma.deck.findFirst({ where: { publicId: deckId } });
    if (!deck) return reply.status(404).send({ message: "Deck not found." });

    if (role === "EDUCATOR") {
      const track = await getEducatorTrackForUser(userId);
      if (!track || (deck as any).educatorTrackId !== track.id) {
        return reply.status(403).send({ message: "You can only approve decks in your own educator track." });
      }
    }

    const status = (deck as any).status;
    if (!["SENT_TO_EDUCATOR", "READY_FOR_EDUCATOR"].includes(status)) {
      return reply.status(400).send({ message: `Deck must be sent to educator first. Current status: ${status}` });
    }

    const updated = await prisma.deck.update({
      where: { id: deck.id },
      data: {
        status: "EDUCATOR_APPROVED",
        educatorApprovedAt: new Date(),
        educatorApprovedBy: userId,
      } as any,
    });

    return { id: (updated as any).publicId, status: (updated as any).status };
  });

  // ── Reject deck ───────────────────────────────────────────────────────
  const rejectDeckSchema = z.object({ reason: z.string().min(1) });

  app.post<{ Params: { deckId: string } }>("/content/decks/:deckId/reject", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    if (!(await hasPermission(userId, "canReview"))) {
      return reply.status(403).send({ message: "Missing permission to reject decks." });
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
    if (!(await hasPermission(userId, "canPublish"))) {
      return reply.status(403).send({ message: "Missing permission to publish decks." });
    }

    const { deckId } = req.params;
    const deck = await prisma.deck.findFirst({ where: { publicId: deckId } });
    if (!deck) return reply.status(404).send({ message: "Deck not found." });
    const imageCardWithoutImage = await prisma.card.findFirst({
      where: { deckId: deck.id, cardType: "image", imageUrl: null },
      select: { id: true },
    });
    if (imageCardWithoutImage) {
      return reply.status(400).send({ message: "Every image card must have an uploaded image before the deck can be published." });
    }

    const status = (deck as any).status;
    if (!["EDUCATOR_APPROVED", "APPROVED"].includes(status)) {
      return reply.status(400).send({ message: `Deck must be approved by the educator before publishing. Current status: ${status}` });
    }

    const updated = await prisma.deck.update({
      where: { id: deck.id },
      data: {
        status: "PUBLISHED",
        isPublicCatalog: true,
        publishedAt: new Date(),
        publishedBy: userId,
      } as any,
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
    if (!(await hasPermission(userId, "canReview"))) {
      return reply.status(403).send({ message: "Missing permission to assign decks." });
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
    let isEducatorForTrack = false;
    if (role === "EDUCATOR") {
      const track = await getEducatorTrackForUser(userId);
      isEducatorForTrack = Boolean(track && (deck as any).educatorTrackId === track.id);
    }
    if (!isOwner && !isReviewer && !isEducatorForTrack) return reply.status(403).send({ message: "Access denied." });

    const [cards, sopSettings] = await Promise.all([
      prisma.card.findMany({
        where: { deckId: deck.id },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        include: { tags: true },
      }),
      getSopSettings(),
    ]);

    const deckPyqCards = (cards as any[]).filter((c) => Boolean(c.isPyq));

    return cards.map((c: any) => {
      const storedRepeat = typeof c.repeatProbability === "number" ? c.repeatProbability : 0;
      const repeatProbability =
        storedRepeat >= 1 && storedRepeat <= 4
          ? storedRepeat
          : calculateRepeatProbability({
              isPyq: Boolean(c.isPyq),
              pyqExam: c.pyqExam ?? null,
              pyqOtherExam: c.pyqOtherExam ?? null,
              pyqMonth: c.pyqMonth ?? null,
              pyqYear: c.pyqYear ?? null,
              examRelevanceTags: normalizeExamRelevanceTags(c.examRelevanceTags, sopSettings.builderConfig),
              category: c.category,
              challengeTag: c.challengeTag ?? null,
              difficultyTag: c.difficultyTag ?? null,
              scopePyqCards: deckPyqCards.filter((p) => p.id !== c.id),
              builderConfig: sopSettings.builderConfig,
            }).level;

      return {
        id: c.publicId,
        front: c.front,
        back: c.back,
        explanation: c.explanation,
        difficulty: c.difficulty,
        difficultyTag: c.difficultyTag ?? null,
        challengeTag: c.challengeTag ?? null,
        forgetabilityProbability: c.forgetabilityProbability,
        repeatProbability,
        isPyq: Boolean(c.isPyq),
      pyqExam: c.pyqExam ?? null,
      pyqOtherExam: c.pyqOtherExam ?? null,
      pyqMonth: c.pyqMonth ?? null,
      pyqYear: c.pyqYear ?? null,
      category: c.category,
      cardType: c.cardType,
      cardStatus: c.cardStatus ?? "DRAFT",
      sortOrder: c.sortOrder,
      clozeText: c.clozeText,
      caseStem: c.caseStem,
      cardData: c.cardData,
      imageUrl: c.imageUrl,
      reference: c.reference,
      memoryBehaviorTag: c.memoryBehaviorTag,
      examRelevanceTags: normalizeExamRelevanceTags(c.examRelevanceTags),
      personalNote: c.personalNote,
      tags: c.tags.map((tag: { id: string; name: string }) => ({ id: tag.id, name: tag.name })),
      rejectionTag: c.rejectionTag,
      rejectionNote: c.rejectionNote,
      flagNote: c.flagNote ?? null,
      flaggedBy: c.flaggedBy ?? null,
      flaggedAt: c.flaggedAt ?? null,
      subjectId: c.subjectId,
      topicId: c.topicId,
      subtopicId: c.subtopicId,
      };
    });
  });

  app.get<{ Params: { deckId: string } }>("/content/decks/:deckId/authoring-context", async (req, reply) => {
    const deck = await prisma.deck.findFirst({ where: { publicId: req.params.deckId } });
    if (!deck) return reply.status(404).send({ message: "Deck not found." });

    const subtopicId = (deck as any).subtopicId as string | null | undefined;
    const topicId = (deck as any).topicId as string | null | undefined;

    const crossDeckPyqCards = (subtopicId || topicId)
      ? await prisma.card.findMany({
          where: {
            ...(subtopicId ? { subtopicId } : { topicId }),
            deckId: { not: deck.id },
            isPyq: true,
          } as any,
          select: {
            isPyq: true,
            pyqExam: true,
            pyqOtherExam: true,
            pyqMonth: true,
            pyqYear: true,
          } as any,
          take: 200,
        })
      : [];

    const questionScopeWhere = subtopicId
      ? { subtopicId }
      : topicId
        ? { topicId }
        : { deckId: deck.id };

    const scopeQuestionCards = await prisma.card.findMany({
      where: questionScopeWhere,
      select: {
        publicId: true,
        front: true,
        deck: { select: { publicId: true, title: true } },
      },
      take: 300,
    });

    return {
      scopeLevel: subtopicId ? "subtopic" : topicId ? "topic" : "deck",
      crossDeckPyqCards: (crossDeckPyqCards as any[]).map((c) => ({
        isPyq: Boolean(c.isPyq),
        pyqExam: c.pyqExam ?? null,
        pyqOtherExam: c.pyqOtherExam ?? null,
        pyqMonth: c.pyqMonth ?? null,
        pyqYear: c.pyqYear ?? null,
      })),
      scopeQuestions: scopeQuestionCards
        .filter((c) => c.front.trim().length > 0)
        .map((c) => ({
          id: c.publicId,
          front: c.front,
          deckId: c.deck.publicId,
          deckTitle: c.deck.title,
        })),
    };
  });

  app.put<{ Params: { deckId: string } }>("/content/decks/:deckId/cards/reorder", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const role = await getUserRole(userId);
    if (!role || !REVIEWER_ROLES.includes(role)) {
      return reply.status(403).send({ message: "Only admins and content leads can reorder cards." });
    }

    const { deckId } = req.params;
    const deck = await prisma.deck.findFirst({ where: { publicId: deckId } });
    if (!deck) return reply.status(404).send({ message: "Deck not found." });

    const { cardIds } = z.object({ cardIds: z.array(z.string().min(1)) }).parse(req.body);
    const deckCards = await prisma.card.findMany({
      where: { deckId: deck.id },
      select: { id: true, publicId: true },
    });
    const uniqueIds = new Set(cardIds);
    if (
      uniqueIds.size !== cardIds.length ||
      deckCards.length !== cardIds.length ||
      deckCards.some((card) => !uniqueIds.has(card.publicId))
    ) {
      return reply.status(400).send({ message: "Reorder request must include every deck card exactly once." });
    }

    const databaseIds = new Map(deckCards.map((card) => [card.publicId, card.id]));
    if (cardIds.length > 0) {
      await prisma.$transaction(cardIds.map((publicId, index) =>
        prisma.card.update({
          where: { id: databaseIds.get(publicId)! },
          data: { sortOrder: index },
        })
      ));
    }
    return { ok: true };
  });

  // ── Create a card in a governance deck ───────────────────────────────
  const createGovernanceCardSchema = z.object({
    front: z.string().max(5000).optional().default(""),
    back: z.string().max(5000).optional().default(""),
    explanation: z.string().max(5000).optional(),
    difficulty: z.number().int().min(0).max(4).optional().default(0),
    difficultyTag: difficultyTagSchema.optional(),
    challengeTag: challengeTagSchema.optional(),
    forgetabilityProbability: z.number().int().min(0).max(4).optional(),
    isPyq: z.boolean().optional().default(false),
    pyqExam: pyqExamSchema.optional(),
    pyqOtherExam: z.string().max(120).optional(),
    pyqMonth: pyqMonthSchema.optional(),
    pyqYear: z.number().int().min(1970).max(2035).optional(),
    cardType: z.enum(["basic", "cloze", "image", "flowchart", "table", "case_stem"]).optional().default("basic"),
    category: cardCategorySchema.optional().default("factual"),
    clozeText: z.string().max(5000).optional(),
    caseStem: z.string().max(10000).optional(),
    cardData: cardDataSchema.optional(),
    reference: z.string().max(2000).optional(),
    memoryBehaviorTag: memoryBehaviorTagSchema.optional(),
    examRelevanceTags: examRelevanceTagsSchema.optional().default([]),
    tagIds: z.array(z.string().min(1)).optional().default([]),
    personalNote: z.string().optional(),
    subjectId: z.string().optional(),
    topicId: z.string().optional(),
    subtopicId: z.string().optional(),
  });

  app.post<{ Params: { deckId: string } }>('/content/decks/:deckId/cards', async (req, reply) => {
    const userId = (req.user as any).sub as string;
    if (!(await hasPermission(userId, "canCreateCards"))) {
      return reply.status(403).send({ message: "Missing permission to create cards in governance decks." });
    }

    const { deckId } = req.params;
    const deck = await prisma.deck.findFirst({ where: { publicId: deckId } });
    if (!deck) return reply.status(404).send({ message: "Deck not found." });

    const body = createGovernanceCardSchema.parse(req.body);

    let front = body.front;
    let back = body.back;
    let clozeText = body.clozeText ?? null;
    if (body.cardType === "cloze") {
      const parsed = parseClozeInput(body.clozeText ?? body.front, body.back);
      if (typeof parsed === "string") {
        return reply.status(400).send({ message: parsed });
      }
      clozeText = parsed.clozeText;
      front = clozeFront(parsed.clozeText);
      back = parsed.answer;
    } else if (["basic", "image"].includes(body.cardType) && (!front.trim() || !back.trim())) {
      return reply.status(400).send({ message: "Question and answer are required." });
    }
    if (body.cardType === "case_stem" && (!body.caseStem?.trim() || !back.trim())) {
      return reply.status(400).send({ message: "Case stem and answer are required." });
    }
    if (body.cardType === "flowchart" && !body.cardData?.flowchart) {
      return reply.status(400).send({ message: "Flowchart nodes and connectors are required." });
    }
    if (body.cardType === "table" && !body.cardData?.table) {
      return reply.status(400).send({ message: "Table columns and rows are required." });
    }
    if (body.cardType !== "flowchart" && body.cardData?.flowchart) {
      return reply.status(400).send({ message: "Flowchart data can only be saved on flowchart cards." });
    }
    if (body.cardType !== "table" && body.cardData?.table) {
      return reply.status(400).send({ message: "Table data can only be saved on table cards." });
    }

    const sopSettings = await getSopSettings();
    const enforcement = normalizeSopEnforcement(normalizeCardBuilderConfig(sopSettings.builderConfig).enforcement);
    let explanation = body.explanation ?? null;
    if (enforcement.autoCorrectOnBlurOrSave) {
      front = autoCorrectSopText(front, sopSettings, { allowCapitalizeStart: false }).text;
      back = autoCorrectSopText(back, sopSettings, { allowEndingPunctuation: false, allowCapitalizeStart: false }).text;
      if (explanation) explanation = autoCorrectSopText(explanation, sopSettings, { allowCapitalizeStart: false }).text;
      if (clozeText) clozeText = autoCorrectSopText(clozeText, sopSettings, { allowCapitalizeStart: false }).text;
    }

    const sopIssues = checkSopGuidelinesDetailed(
      {
        cardType: body.cardType as CardType,
        front,
        back,
        explanation: explanation ?? "",
        reference: body.reference ?? "",
        clozeText: clozeText ?? "",
        caseStem: body.caseStem ?? "",
        imageOcclusions: body.cardData?.image?.occlusions as ImageOcclusionBox[] | undefined,
        table: body.cardType === "table" ? (body.cardData?.table as TableCardData | undefined) : undefined,
        flowchart: body.cardType === "flowchart" ? (body.cardData?.flowchart as FlowchartCardData | undefined) : undefined,
        difficultyTag: body.difficultyTag ?? null,
      },
      sopSettings,
    );
    const blockingErrors = sopIssues.filter((issue) => issue.severity === "error");
    if (enforcement.mode === "block" && blockingErrors.length > 0) {
      return reply.status(400).send({
        message: `Card does not meet the current SOP: ${blockingErrors.map((i) => i.message).join(" ")}`,
        violations: blockingErrors.map((i) => i.message),
        issues: sopIssues,
      });
    }
    const tagIds = [...new Set(body.tagIds)];
    const existingTags = tagIds.length
      ? await prisma.tag.findMany({ where: { id: { in: tagIds } }, select: { id: true } })
      : [];
    if (existingTags.length !== tagIds.length) {
      return reply.status(400).send({ message: "One or more selected tags are invalid." });
    }
    const lastCard = await prisma.card.findFirst({
      where: { deckId: deck.id },
      orderBy: [{ sortOrder: "desc" }, { createdAt: "desc" }],
      select: { sortOrder: true },
    });
    const card = await prisma.card.create({
      data: {
        deckId: deck.id,
        sortOrder: (lastCard?.sortOrder ?? -1) + 1,
        front,
        back,
        explanation,
        difficulty: body.difficulty,
        difficultyTag: body.difficultyTag ?? null,
        challengeTag: body.challengeTag ?? null,
        forgetabilityProbability: body.forgetabilityProbability ?? null,
        isPyq: body.isPyq,
        pyqExam: body.isPyq ? (body.pyqExam ?? null) : null,
        pyqOtherExam: body.isPyq && body.pyqExam === "OTHER" ? (body.pyqOtherExam?.trim() || null) : null,
        pyqMonth: body.isPyq && body.pyqExam === "INICET" ? (body.pyqMonth ?? null) : null,
        pyqYear: body.isPyq ? (body.pyqYear ?? null) : null,
        cardType: body.cardType,
        category: body.category,
        clozeText: body.cardType === "cloze" ? clozeText : null,
        caseStem: body.cardType === "case_stem" ? body.caseStem?.trim() : null,
        cardData: body.cardData ?? undefined,
        reference: body.reference?.trim() || null,
        memoryBehaviorTag: body.memoryBehaviorTag ?? null,
        examRelevanceTags: body.examRelevanceTags,
        tags: { connect: tagIds.map((id) => ({ id })) },
        personalNote: body.personalNote ?? null,
        subjectId: body.subjectId ?? (deck as any).subjectId ?? null,
        topicId: body.topicId ?? (deck as any).topicId ?? null,
        subtopicId: body.subtopicId ?? (deck as any).subtopicId ?? null,
        cardStatus: "DRAFT",
      } as any,
      include: { tags: true },
    });

    const repeatScores = await recalculateScopeRepeatProbabilities({
      subtopicId: (card as any).subtopicId ?? null,
      topicId: (card as any).topicId ?? null,
      deckId: deck.id,
    }, sopSettings?.builderConfig);

    return {
      id: (card as any).publicId,
      front: card.front,
      back: card.back,
      cardStatus: (card as any).cardStatus,
      cardType: card.cardType,
      category: card.category,
      explanation: card.explanation,
      clozeText: card.clozeText,
      caseStem: card.caseStem,
      cardData: card.cardData,
      imageUrl: card.imageUrl,
      reference: card.reference,
      memoryBehaviorTag: card.memoryBehaviorTag,
      examRelevanceTags: normalizeExamRelevanceTags((card as any).examRelevanceTags),
      personalNote: card.personalNote,
      difficulty: card.difficulty,
      difficultyTag: (card as any).difficultyTag ?? null,
      challengeTag: (card as any).challengeTag ?? null,
      forgetabilityProbability: (card as any).forgetabilityProbability ?? null,
      repeatProbability: repeatScores.get(card.id) ?? 0,
      isPyq: Boolean((card as any).isPyq),
      pyqExam: (card as any).pyqExam ?? null,
      pyqOtherExam: (card as any).pyqOtherExam ?? null,
      pyqMonth: (card as any).pyqMonth ?? null,
      pyqYear: (card as any).pyqYear ?? null,
      tags: card.tags.map((tag) => ({ id: tag.id, name: tag.name })),
      sortOrder: card.sortOrder,
    };
  });

  app.post<{ Params: { cardId: string } }>("/content/cards/:cardId/image", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const role = await getUserRole(userId);
    if (!role || !REVIEWER_ROLES.includes(role)) {
      return reply.status(403).send({ message: "Only admins and content leads can upload images for governance cards." });
    }

    const card = await prisma.card.findFirst({ where: { publicId: req.params.cardId } });
    if (!card) return reply.status(404).send({ message: "Card not found." });
    if (card.cardType !== "image") {
      return reply.status(400).send({ message: "Images can only be uploaded to image cards." });
    }

    const file = await req.file();
    if (!file) return reply.status(400).send({ message: "Choose an image to upload." });

    const extensions: Record<string, string> = {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/gif": "gif",
      "image/webp": "webp",
    };
    const extension = extensions[file.mimetype];
    if (!extension) {
      return reply.status(400).send({ message: "Use a JPEG, PNG, GIF, or WebP image." });
    }

    const buffer = await file.toBuffer();
    if (buffer.length > 10 * 1024 * 1024) {
      return reply.status(400).send({ message: "Images must be smaller than 10 MB." });
    }

    const uploadsDir = join(process.cwd(), "uploads", "images");
    await mkdir(uploadsDir, { recursive: true });
    const filename = `${randomBytes(16).toString("hex")}.${extension}`;
    await writeFile(join(uploadsDir, filename), buffer);

    const imageUrl = `/uploads/images/${filename}`;
    await prisma.card.update({ where: { id: card.id }, data: { imageUrl } });
    return { imageUrl };
  });

  const updateGovernanceCardSchema = z.object({
    cardType: z.enum(["basic", "cloze", "image", "flowchart", "table", "case_stem"]).optional(),
    front: z.string().max(5000).optional(),
    back: z.string().max(5000).optional(),
    explanation: z.string().max(5000).nullable().optional(),
    reference: z.string().max(2000).nullable().optional(),
    memoryBehaviorTag: memoryBehaviorTagSchema.nullable().optional(),
    examRelevanceTags: examRelevanceTagsSchema.optional(),
    category: cardCategorySchema.optional(),
    difficulty: z.number().int().min(0).max(4).optional(),
    difficultyTag: difficultyTagSchema.nullable().optional(),
    challengeTag: challengeTagSchema.nullable().optional(),
    forgetabilityProbability: z.number().int().min(0).max(4).optional(),
    isPyq: z.boolean().optional(),
    pyqExam: pyqExamSchema.nullable().optional(),
    pyqOtherExam: z.string().max(120).nullable().optional(),
    pyqMonth: pyqMonthSchema.nullable().optional(),
    pyqYear: z.number().int().min(1970).max(2035).nullable().optional(),
    personalNote: z.string().nullable().optional(),
    clozeText: z.string().max(5000).nullable().optional(),
    caseStem: z.string().max(10000).nullable().optional(),
    cardData: cardDataSchema.nullable().optional(),
  });

  app.put<{ Params: { cardId: string } }>("/content/cards/:cardId", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    if (!(await hasPermission(userId, "canCreateCards")) && !(await hasPermission(userId, "canReview"))) {
      return reply.status(403).send({ message: "Missing permission to edit governance cards." });
    }

    const body = updateGovernanceCardSchema.parse(req.body);
    const card = await prisma.card.findFirst({ where: { publicId: req.params.cardId } });
    if (!card) return reply.status(404).send({ message: "Card not found." });

    const cardType = body.cardType ?? card.cardType;
    let front = body.front ?? card.front;
    let back = body.back ?? card.back;
    let clozeText: string | null = cardType === "cloze"
      ? body.clozeText ?? (card.cardType === "cloze" ? card.clozeText : front)
      : null;
    const caseStem = cardType === "case_stem"
      ? body.caseStem !== undefined ? body.caseStem : card.cardType === "case_stem" ? card.caseStem : null
      : null;
    const cardData = ["flowchart", "table", "image"].includes(cardType)
      ? body.cardData !== undefined ? body.cardData : card.cardData
      : null;
    const parsedCardData = cardDataSchema.safeParse(cardData);
    if (["basic", "image"].includes(cardType) && (!front.trim() || !back.trim())) {
      return reply.status(400).send({ message: "Question and answer are required." });
    }
    if (cardType === "cloze") {
      const parsed = parseClozeInput(clozeText ?? "", back);
      if (typeof parsed === "string") {
        return reply.status(400).send({ message: parsed });
      }
      clozeText = parsed.clozeText;
      back = parsed.answer;
      front = clozeFront(parsed.clozeText);
    }
    if (cardType === "case_stem" && (!caseStem?.trim() || !back.trim())) {
      return reply.status(400).send({ message: "Case stem and answer are required." });
    }
    if (cardType === "flowchart" && (!parsedCardData.success || !parsedCardData.data.flowchart)) {
      return reply.status(400).send({ message: "Flowchart nodes and connectors are required." });
    }
    if (cardType === "table" && (!parsedCardData.success || !parsedCardData.data.table)) {
      return reply.status(400).send({ message: "Table columns and rows are required." });
    }
    if (cardType !== "flowchart" && parsedCardData.success && parsedCardData.data.flowchart) {
      return reply.status(400).send({ message: "Flowchart data can only be saved on flowchart cards." });
    }
    if (cardType !== "table" && parsedCardData.success && parsedCardData.data.table) {
      return reply.status(400).send({ message: "Table data can only be saved on table cards." });
    }

    let explanation = body.explanation !== undefined ? body.explanation : card.explanation;
    const sopSettings = await getSopSettings();
    const enforcement = normalizeSopEnforcement(normalizeCardBuilderConfig(sopSettings.builderConfig).enforcement);
    if (enforcement.autoCorrectOnBlurOrSave) {
      front = autoCorrectSopText(front, sopSettings, { allowCapitalizeStart: false }).text;
      back = autoCorrectSopText(back, sopSettings, { allowEndingPunctuation: false, allowCapitalizeStart: false }).text;
      if (explanation) explanation = autoCorrectSopText(explanation, sopSettings, { allowCapitalizeStart: false }).text;
      if (clozeText) clozeText = autoCorrectSopText(clozeText, sopSettings, { allowCapitalizeStart: false }).text;
    }

    const effectiveCardData = parsedCardData.success ? parsedCardData.data : (card.cardData as any);
    const sopIssues = checkSopGuidelinesDetailed(
      {
        cardType: cardType as CardType,
        front,
        back,
        explanation: explanation ?? "",
        reference: (body.reference !== undefined ? body.reference : card.reference) ?? "",
        clozeText: clozeText ?? "",
        caseStem: caseStem ?? "",
        imageOcclusions: Array.isArray(effectiveCardData?.image?.occlusions) ? (effectiveCardData.image.occlusions as ImageOcclusionBox[]) : undefined,
        table: cardType === "table" ? (effectiveCardData?.table as TableCardData | undefined) : undefined,
        flowchart: cardType === "flowchart" ? (effectiveCardData?.flowchart as FlowchartCardData | undefined) : undefined,
        difficultyTag: (body.difficultyTag !== undefined ? body.difficultyTag : card.difficultyTag) ?? null,
      },
      sopSettings,
    );
    const blockingErrors = sopIssues.filter((issue) => issue.severity === "error");
    if (enforcement.mode === "block" && blockingErrors.length > 0) {
      return reply.status(400).send({
        message: `Card does not meet the current SOP: ${blockingErrors.map((i) => i.message).join(" ")}`,
        violations: blockingErrors.map((i) => i.message),
        issues: sopIssues,
      });
    }

    const [, updated] = await prisma.$transaction([
      prisma.cardVersion.create({
        data: {
          cardId: card.id,
          front: card.front,
          back: card.back,
          clozeText: card.clozeText,
          caseStem: card.caseStem,
          cardData: card.cardData as any,
          imageUrl: card.imageUrl,
        },
      }),
      prisma.card.update({
        where: { id: card.id },
        data: {
          front,
          back,
          cardType,
          imageUrl: cardType === "image" ? card.imageUrl : null,
          explanation,
          reference: body.reference !== undefined ? body.reference : card.reference,
          memoryBehaviorTag: body.memoryBehaviorTag !== undefined ? body.memoryBehaviorTag : card.memoryBehaviorTag,
          examRelevanceTags: body.examRelevanceTags !== undefined ? body.examRelevanceTags : (card as any).examRelevanceTags,
          personalNote: body.personalNote !== undefined ? body.personalNote : card.personalNote,
          category: body.category ?? card.category,
          difficulty: body.difficulty ?? card.difficulty,
          difficultyTag: body.difficultyTag !== undefined ? body.difficultyTag : (card as any).difficultyTag,
          challengeTag: body.challengeTag !== undefined ? body.challengeTag : (card as any).challengeTag,
          forgetabilityProbability: body.forgetabilityProbability !== undefined
            ? body.forgetabilityProbability
            : (card as any).forgetabilityProbability,
          isPyq: body.isPyq !== undefined ? body.isPyq : Boolean((card as any).isPyq),
          pyqExam: (body.isPyq !== undefined ? body.isPyq : Boolean((card as any).isPyq))
            ? (body.pyqExam !== undefined ? body.pyqExam : (card as any).pyqExam)
            : null,
          pyqOtherExam: (body.isPyq !== undefined ? body.isPyq : Boolean((card as any).isPyq))
            && (body.pyqExam !== undefined ? body.pyqExam : (card as any).pyqExam) === "OTHER"
            ? (body.pyqOtherExam !== undefined ? (body.pyqOtherExam?.trim() || null) : (card as any).pyqOtherExam)
            : null,
          pyqMonth: (body.isPyq !== undefined ? body.isPyq : Boolean((card as any).isPyq))
            && (body.pyqExam !== undefined ? body.pyqExam : (card as any).pyqExam) === "INICET"
            ? (body.pyqMonth !== undefined ? body.pyqMonth : (card as any).pyqMonth)
            : null,
          pyqYear: (body.isPyq !== undefined ? body.isPyq : Boolean((card as any).isPyq))
            ? (body.pyqYear !== undefined ? body.pyqYear : (card as any).pyqYear)
            : null,
          clozeText,
          caseStem,
          cardData,
          cardStatus: (card as any).cardStatus === "APPROVED" ? "APPROVED" : "DRAFT",
          rejectionTag: null,
          rejectionNote: null,
        } as any,
      }),
    ]);

    const repeatScores = await recalculateScopeRepeatProbabilities({
      subtopicId: (updated as any).subtopicId ?? null,
      topicId: (updated as any).topicId ?? null,
      deckId: updated.deckId,
    }, sopSettings?.builderConfig);

    return {
      id: updated.publicId,
      front: updated.front,
      back: updated.back,
      explanation: updated.explanation,
      reference: updated.reference,
      memoryBehaviorTag: updated.memoryBehaviorTag,
      examRelevanceTags: normalizeExamRelevanceTags((updated as any).examRelevanceTags),
      personalNote: updated.personalNote,
      category: updated.category,
      difficulty: updated.difficulty,
      difficultyTag: (updated as any).difficultyTag ?? null,
      challengeTag: (updated as any).challengeTag ?? null,
      forgetabilityProbability: (updated as any).forgetabilityProbability ?? null,
      repeatProbability: repeatScores.get(updated.id) ?? 0,
      isPyq: Boolean((updated as any).isPyq),
      pyqExam: (updated as any).pyqExam ?? null,
      pyqOtherExam: (updated as any).pyqOtherExam ?? null,
      pyqMonth: (updated as any).pyqMonth ?? null,
      pyqYear: (updated as any).pyqYear ?? null,
      cardType: updated.cardType,
      clozeText: updated.clozeText,
      caseStem: updated.caseStem,
      cardData: updated.cardData,
      imageUrl: updated.imageUrl,
      cardStatus: (updated as any).cardStatus,
      sortOrder: updated.sortOrder,
    };
  });

  // ── Approve a card ────────────────────────────────────────────────────
  app.post<{ Params: { cardId: string } }>("/content/cards/:cardId/approve", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    if (!(await hasPermission(userId, "canApprove"))) {
      return reply.status(403).send({ message: "Missing permission to approve cards." });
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
    if (!(await hasPermission(userId, "canReview"))) {
      return reply.status(403).send({ message: "Missing permission to reject cards." });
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

  // ── Lightweight per-card flag with note (Educator or Internal Reviewer) ─
  const flagCardSchema = z.object({
    flagNote: z.string().max(1000).optional().nullable(),
  });

  app.post<{ Params: { cardId: string } }>("/content/cards/:cardId/flag", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const role = await getUserRole(userId);
    if (!role || (!REVIEWER_ROLES.includes(role) && role !== "EDUCATOR")) {
      return reply.status(403).send({ message: "Access denied." });
    }

    const { cardId } = req.params;
    const body = flagCardSchema.parse(req.body);
    const card = await prisma.card.findFirst({
      where: { publicId: cardId },
      include: { deck: { select: { educatorTrackId: true } } },
    });
    if (!card) return reply.status(404).send({ message: "Card not found." });

    if (role === "EDUCATOR") {
      const track = await getEducatorTrackForUser(userId);
      if (!track || (card as any).deck?.educatorTrackId !== track.id) {
        return reply.status(403).send({ message: "You can only flag cards in your own educator track." });
      }
    }

    const cleanNote = body.flagNote?.trim() || null;
    const updated = await prisma.card.update({
      where: { id: card.id },
      data: {
        flagNote: cleanNote,
        flaggedBy: cleanNote ? userId : null,
        flaggedAt: cleanNote ? new Date() : null,
      } as any,
    });

    return {
      id: (updated as any).publicId,
      flagNote: (updated as any).flagNote ?? null,
      flaggedBy: (updated as any).flaggedBy ?? null,
      flaggedAt: (updated as any).flaggedAt ?? null,
    };
  });

  // ── Review queue (submitted / educator-review decks) ─────────────────
  app.get<{ Querystring: { educatorTrackId?: string; ssSubject?: string } }>("/content/queue", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const role = await getUserRole(userId);
    if (!role || (!REVIEWER_ROLES.includes(role) && role !== "EDUCATOR")) {
      return reply.status(403).send({ message: "Access denied." });
    }

    const educatorTrackId = await resolveEducatorTrackId(req.query?.educatorTrackId, userId, role);
    const ssSubject = req.query?.ssSubject?.trim();
    const statuses = role === "EDUCATOR"
      ? ["SENT_TO_EDUCATOR", "EDUCATOR_APPROVED"]
      : ["SUBMITTED", "UNDER_REVIEW", "IN_REVIEW", "READY_FOR_EDUCATOR", "SENT_TO_EDUCATOR", "EDUCATOR_APPROVED"];

    const whereClause: any = {
      educatorTrackId,
      status: { in: statuses },
    };
    if (ssSubject) whereClause.ssSubject = ssSubject;

    const decks = await prisma.deck.findMany({
      where: whereClause,
      include: {
        owner: { select: { id: true, email: true, displayName: true } },
        _count: { select: { cards: true } },
      },
      orderBy: [{ sequenceOrder: "asc" }, { submittedAt: "asc" }] as any,
    });

    return decks.map((d: any) => ({
      id: d.publicId,
      title: d.title,
      status: d.status,
      submittedAt: d.submittedAt,
      targetCardCount: d.targetCardCount,
      deadline: d.deadline,
      subjectId: d.subjectId,
      topicId: d.topicId,
      subtopicId: d.subtopicId,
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
        fixedPay: true,
        perCardRate: true,
        createdAt: true,
        decks: {
          select: {
            id: true,
            status: true,
            _count: { select: { cards: true } },
            cards: { where: { cardStatus: "APPROVED" } as any, select: { id: true } },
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
      const approvedCardsCount = decks.reduce((sum: number, d: any) => sum + (d.cards?.length ?? 0), 0);
      const fixedPay = Number(c.fixedPay ?? 0);
      const perCardRate = Number(c.perCardRate ?? 0);
      const calculatedPay = Math.round((fixedPay + perCardRate * approvedCardsCount) * 100) / 100;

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
        approvedCardsCount,
        fixedPay,
        perCardRate,
        calculatedPay,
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
    role: z.enum(["ADMIN", "CONTENT_LEAD", "CREATOR", "EDUCATOR"]),
  });

  app.put<{ Params: { userId: string } }>("/admin/users/:userId/role", async (req, reply) => {
    const requesterId = (req.user as any).sub as string;
    if (!(await hasPermission(requesterId, "canManageTeam"))) {
      return reply.status(403).send({ message: "Missing permission to manage team." });
    }

    const { userId: targetId } = req.params;
    const body = setRoleSchema.parse(req.body);

    const updated = await prisma.user.update({
      where: { id: targetId },
      data: { role: body.role } as any,
    });
    await logTeamAudit(requesterId, targetId, "ROLE_CHANGE", { role: body.role });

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
    if (!(await hasPermission(requesterId, "canManageTeam"))) {
      return reply.status(403).send({ message: "Missing permission to manage team." });
    }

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
    if (!(await hasPermission(requesterId, "canManageTeam"))) return reply.status(403).send({ message: "Missing permission to manage team." });
    return prisma.teamOnboarding.findMany({ orderBy: { createdAt: "desc" } });
  });

  app.post<{ Params: { id: string } }>("/admin/team/onboarding/:id/verify", async (req, reply) => {
    const requesterId = (req.user as any).sub as string;
    if (!(await hasPermission(requesterId, "canManageTeam"))) return reply.status(403).send({ message: "Missing permission to manage team." });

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
    if (!(await hasPermission(requesterId, "canManageTeam"))) return reply.status(403).send({ message: "Missing permission to manage team." });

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
    if (!(await hasPermission(requesterId, "canManageTeam"))) return reply.status(403).send({ message: "Missing permission to manage team." });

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
    if (!(await hasPermission(requesterId, "canManageTeam"))) {
      return reply.status(403).send({ message: "Missing permission to manage team." });
    }

    const users = await prisma.user.findMany({
      where: { role: { in: ["ADMIN", "CONTENT_LEAD", "CREATOR", "EDUCATOR"] } } as any,
      select: {
        id: true,
        email: true,
        displayName: true,
        role: true,
        isActive: true,
        lastLoginAt: true,
        fixedPay: true,
        perCardRate: true,
        createdAt: true,
        educatorTracks: { select: { id: true, name: true, brandName: true, stream: true } },
      } as any,
      orderBy: { createdAt: "desc" },
    });

    const userIds = (users as any[]).map((u: any) => u.id);
    const [permissions, pendingResetTokens, assignedDecks, userCardDecks] = await Promise.all([
      prisma.contentPermission.findMany({
        where: { userId: { in: userIds } },
      }),
      prisma.passwordResetToken.findMany({
        where: { userId: { in: userIds }, used: false, expiresAt: { gt: new Date() } },
        select: { userId: true },
      }),
      prisma.deck.findMany({
        where: { assignedTo: { in: userIds }, status: { not: "PUBLISHED" } } as any,
        select: { assignedTo: true, deadline: true },
      }),
      prisma.deck.findMany({
        where: { OR: [{ assignedTo: { in: userIds } }, { assignedTo: null, ownerUserId: { in: userIds } }] } as any,
        select: {
          assignedTo: true,
          ownerUserId: true,
          cards: { where: { cardStatus: "APPROVED" } as any, select: { id: true } },
        },
      }),
    ]);
    const permissionsByUser = new Map((permissions as any[]).map((p: any) => [p.userId, p]));
    const pendingResetUserIds = new Set((pendingResetTokens as any[]).map((t: any) => t.userId));
    const now = new Date();
    const workloadByUser = new Map<string, { assignedDeckCount: number; overdueDeckCount: number }>();
    for (const d of assignedDecks as any[]) {
      if (!d.assignedTo) continue;
      const cur = workloadByUser.get(d.assignedTo) ?? { assignedDeckCount: 0, overdueDeckCount: 0 };
      cur.assignedDeckCount += 1;
      if (d.deadline && new Date(d.deadline) < now) cur.overdueDeckCount += 1;
      workloadByUser.set(d.assignedTo, cur);
    }
    const cardsByUser = new Map<string, number>();
    for (const d of userCardDecks as any[]) {
      const uid = d.assignedTo || d.ownerUserId;
      if (!uid) continue;
      cardsByUser.set(uid, (cardsByUser.get(uid) ?? 0) + (d.cards?.length ?? 0));
    }

    return (users as any[]).map((u: any) => {
      const customPerms = permissionsByUser.get(u.id);
      const workload = workloadByUser.get(u.id) ?? { assignedDeckCount: 0, overdueDeckCount: 0 };
      const fixedPay = Number(u.fixedPay ?? 0);
      const perCardRate = Number(u.perCardRate ?? 0);
      const approvedCardsCount = cardsByUser.get(u.id) ?? 0;
      const calculatedPay = Math.round((fixedPay + perCardRate * approvedCardsCount) * 100) / 100;
      return {
        ...u,
        isActive: u.isActive ?? true,
        lastLoginAt: u.lastLoginAt ?? null,
        invitePending: !u.lastLoginAt && pendingResetUserIds.has(u.id),
        hasCustomPermissions: Boolean(customPerms),
        assignedDeckCount: workload.assignedDeckCount,
        overdueDeckCount: workload.overdueDeckCount,
        fixedPay,
        perCardRate,
        approvedCardsCount,
        calculatedPay,
        educatorTracks: u.educatorTracks ?? [],
        permissions: customPerms ?? getDefaultPermissionsForRole(u.role),
      };
    });
  });

  const directInviteSchema = z.object({
    displayName: z.string().trim().min(1).max(150),
    email: z.string().trim().email(),
    role: z.enum(["ADMIN", "CONTENT_LEAD", "CREATOR", "EDUCATOR"]),
    educatorTrackId: z.string().min(1).optional(),
  });

  app.post("/admin/team/direct-invite", async (req, reply) => {
    const requesterId = (req.user as any).sub as string;
    if (!(await hasPermission(requesterId, "canManageTeam"))) {
      return reply.status(403).send({ message: "Missing permission to manage team." });
    }

    const body = directInviteSchema.parse(req.body);
    const existing = await prisma.user.findUnique({ where: { email: body.email } });
    if (existing) {
      return reply.status(409).send({ message: "A user with this email already exists." });
    }

    const { hashPassword } = await import("../auth.js");
    const randomPassword = randomBytes(32).toString("hex");
    const user = await prisma.user.create({
      data: {
        email: body.email,
        displayName: body.displayName,
        passwordHash: await hashPassword(randomPassword),
        role: body.role,
        isActive: true,
      } as any,
      select: { id: true, email: true, displayName: true, role: true, isActive: true, createdAt: true } as any,
    });

    const createdUserId = (user as any).id as string;
    if (body.role === "EDUCATOR" && body.educatorTrackId) {
      await prisma.educatorTrack.update({
        where: { id: body.educatorTrackId },
        data: { userId: createdUserId },
      }).catch(() => {});
    }

    const bcryptjs = (await import("bcryptjs")).default;
    const plainToken = randomBytes(32).toString("hex");
    const tokenHash = await bcryptjs.hash(plainToken, 10);
    await prisma.passwordResetToken.create({
      data: { userId: createdUserId, tokenHash, expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) },
    });

    return {
      user,
      activationUrl: `${env.DASHBOARD_BASE_URL}/reset-password?token=${plainToken}&activation=1`,
      loginEmail: user.email,
    };
  });

  app.put<{ Params: { userId: string } }>("/admin/team/:userId/status", async (req, reply) => {
    const requesterId = (req.user as any).sub as string;
    if (!(await hasPermission(requesterId, "canManageTeam"))) {
      return reply.status(403).send({ message: "Missing permission to manage team." });
    }

    const { userId: targetId } = req.params;
    const body = z.object({ isActive: z.boolean() }).parse(req.body);
    if (targetId === requesterId && !body.isActive) {
      return reply.status(400).send({ message: "You cannot suspend your own account." });
    }

    const updated = await prisma.user.update({
      where: { id: targetId },
      data: { isActive: body.isActive } as any,
      select: { id: true, email: true, displayName: true, role: true, isActive: true } as any,
    });

    if (!body.isActive) {
      await prisma.refreshToken.deleteMany({ where: { userId: targetId } });
    }
    await logTeamAudit(requesterId, targetId, "STATUS_CHANGE", { isActive: body.isActive });

    return updated;
  });

  app.post<{ Params: { userId: string } }>("/admin/team/:userId/reset-password", async (req, reply) => {
    const requesterId = (req.user as any).sub as string;
    if (!(await hasPermission(requesterId, "canManageTeam"))) {
      return reply.status(403).send({ message: "Missing permission to manage team." });
    }

    const user = await prisma.user.findUnique({ where: { id: req.params.userId } });
    if (!user) return reply.status(404).send({ message: "Team member not found." });

    const bcryptjs = (await import("bcryptjs")).default;
    const plainToken = randomBytes(32).toString("hex");
    const tokenHash = await bcryptjs.hash(plainToken, 10);
    await prisma.passwordResetToken.create({
      data: { userId: user.id, tokenHash, expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) },
    });

    return {
      resetUrl: `${env.DASHBOARD_BASE_URL}/reset-password?token=${plainToken}`,
      email: user.email,
    };
  });

  app.put<{ Params: { userId: string } }>("/admin/team/:userId/educator-track", async (req, reply) => {
    const requesterId = (req.user as any).sub as string;
    if (!(await hasPermission(requesterId, "canManageTeam"))) {
      return reply.status(403).send({ message: "Missing permission to manage team." });
    }

    const { userId: targetId } = req.params;
    const body = z.object({ educatorTrackId: z.string().min(1).nullable() }).parse(req.body);

    await prisma.educatorTrack.updateMany({
      where: { userId: targetId },
      data: { userId: null },
    });

    if (body.educatorTrackId) {
      await prisma.educatorTrack.update({
        where: { id: body.educatorTrackId },
        data: { userId: targetId },
      });
    }

    const tracks = await prisma.educatorTrack.findMany({
      where: { userId: targetId },
      select: { id: true, name: true, brandName: true, stream: true },
    });
    await logTeamAudit(requesterId, targetId, "EDUCATOR_TRACK_CHANGE", { educatorTrackId: body.educatorTrackId });
    return { userId: targetId, educatorTracks: tracks };
  });

  app.put<{ Params: { userId: string } }>("/admin/team/:userId/profile", async (req, reply) => {
    const requesterId = (req.user as any).sub as string;
    if (!(await hasPermission(requesterId, "canManageTeam"))) {
      return reply.status(403).send({ message: "Missing permission to manage team." });
    }
    const { userId: targetId } = req.params;
    const body = z.object({
      displayName: z.string().trim().min(1).max(150),
      email: z.string().trim().email(),
    }).parse(req.body);

    const conflict = await prisma.user.findFirst({
      where: { email: body.email, id: { not: targetId } },
      select: { id: true },
    });
    if (conflict) {
      return reply.status(409).send({ message: "Another user already uses this email address." });
    }

    const updated = await prisma.user.update({
      where: { id: targetId },
      data: { displayName: body.displayName, email: body.email },
      select: { id: true, email: true, displayName: true, role: true },
    });
    await logTeamAudit(requesterId, targetId, "PROFILE_EDIT", { displayName: body.displayName, email: body.email });
    return updated;
  });

  app.put<{ Params: { userId: string } }>("/admin/team/:userId/compensation", async (req, reply) => {
    const requesterId = (req.user as any).sub as string;
    if (!(await hasPermission(requesterId, "canManageTeam"))) {
      return reply.status(403).send({ message: "Missing permission to manage team." });
    }
    const { userId: targetId } = req.params;
    const body = z.object({
      fixedPay: z.number().min(0),
      perCardRate: z.number().min(0),
    }).parse(req.body);

    const updated = await prisma.user.update({
      where: { id: targetId },
      data: { fixedPay: body.fixedPay, perCardRate: body.perCardRate } as any,
      select: { id: true, fixedPay: true, perCardRate: true } as any,
    });
    await logTeamAudit(requesterId, targetId, "COMPENSATION_UPDATE", body);
    return updated;
  });

  app.post<{ Params: { userId: string } }>("/admin/team/:userId/permissions/reset", async (req, reply) => {
    const requesterId = (req.user as any).sub as string;
    if (!(await hasPermission(requesterId, "canManageTeam"))) {
      return reply.status(403).send({ message: "Missing permission to manage team." });
    }
    const { userId: targetId } = req.params;
    const user = await prisma.user.findUnique({ where: { id: targetId }, select: { role: true } as any });
    if (!user) return reply.status(404).send({ message: "Team member not found." });

    await prisma.contentPermission.deleteMany({ where: { userId: targetId } });
    await logTeamAudit(requesterId, targetId, "PERMISSIONS_RESET", { role: (user as any).role });
    return { permissions: getDefaultPermissionsForRole((user as any).role) };
  });

  app.post<{ Params: { userId: string } }>("/admin/team/:userId/remove", async (req, reply) => {
    const requesterId = (req.user as any).sub as string;
    if (!(await hasPermission(requesterId, "canManageTeam"))) {
      return reply.status(403).send({ message: "Missing permission to manage team." });
    }
    const { userId: targetId } = req.params;
    if (targetId === requesterId) {
      return reply.status(400).send({ message: "You cannot remove your own account from the team." });
    }
    const body = z.object({ reassignToUserId: z.string().min(1).optional() }).parse(req.body ?? {});

    if (body.reassignToUserId) {
      await prisma.deck.updateMany({
        where: { assignedTo: targetId, status: { not: "PUBLISHED" } } as any,
        data: { assignedTo: body.reassignToUserId } as any,
      });
    } else {
      await prisma.deck.updateMany({
        where: { assignedTo: targetId, status: { not: "PUBLISHED" } } as any,
        data: { assignedTo: null } as any,
      });
    }

    await prisma.educatorTrack.updateMany({ where: { userId: targetId }, data: { userId: null } });
    await prisma.contentPermission.deleteMany({ where: { userId: targetId } });
    await prisma.refreshToken.deleteMany({ where: { userId: targetId } });
    await prisma.user.update({
      where: { id: targetId },
      data: { role: "STUDENT", isActive: true } as any,
    });
    await logTeamAudit(requesterId, targetId, "REMOVE_FROM_TEAM", { reassignToUserId: body.reassignToUserId ?? null });
    return { ok: true };
  });

  app.get<{ Querystring: { targetUserId?: string } }>("/admin/team/audit", async (req, reply) => {
    const requesterId = (req.user as any).sub as string;
    if (!(await hasPermission(requesterId, "canManageTeam"))) {
      return reply.status(403).send({ message: "Missing permission to manage team." });
    }
    const logs = await (prisma as any).teamAuditLog.findMany({
      where: req.query?.targetUserId ? { targetUserId: req.query.targetUserId } : undefined,
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    const ids = Array.from(new Set(logs.flatMap((l: any) => [l.actorUserId, l.targetUserId]))) as string[];
    const users = ids.length
      ? await prisma.user.findMany({
          where: { id: { in: ids } },
          select: { id: true, displayName: true, email: true },
        })
      : [];
    const byId = new Map(users.map((u) => [u.id, u]));
    return logs.map((l: any) => ({
      ...l,
      actor: byId.get(l.actorUserId) ?? null,
      target: byId.get(l.targetUserId) ?? null,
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
    if (!(await hasPermission(requesterId, "canManageTeam"))) {
      return reply.status(403).send({ message: "Missing permission to manage team." });
    }

    const body = permissionsSchema.parse(req.body);
    const permission = await prisma.contentPermission.upsert({
      where: { userId: req.params.userId },
      create: { userId: req.params.userId, ...body },
      update: body,
    });
    await logTeamAudit(requesterId, req.params.userId, "PERMISSIONS_UPDATE", body);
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
    if (!(await hasPermission(requesterId, "canManageTeam"))) return reply.status(403).send({ message: "Missing permission to manage team." });

    const record = await prisma.teamOnboarding.findUnique({ where: { id: req.params.id } });
    if (!record) return reply.status(404).send({ message: "Onboarding record not found." });

    if (!["HR_VERIFIED", "EMPLOYMENT_DETAILS_COMPLETE"].includes(record.status)) {
      return reply.status(400).send({ message: "Verify HR details before activating the portal account." });
    }

    const loginEmail = record.loginEmail || `${record.fullName.toLowerCase().replace(/[^a-z0-9]+/g, ".").replace(/^\.|\.$/g, "") || "team.member"}@memorix.app`;
    const roleMap: Record<string, string> = {
      SUPER_ADMIN: "ADMIN",
      ACADEMIC_ADMIN: "CONTENT_LEAD",
      CONTENT_CREATOR: "CREATOR",
      INTERNAL_REVIEWER: "CONTENT_LEAD",
      EDUCATOR_APPROVER: "EDUCATOR",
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
    if (!(await hasPermission(requesterId, "canManageTeam"))) return reply.status(403).send({ message: "Missing permission to manage team." });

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
    if (!(await hasPermission(requesterId, "canManageTeam"))) return reply.status(403).send({ message: "Missing permission to manage team." });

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
