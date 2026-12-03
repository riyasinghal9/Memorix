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

// ── SOP Constants ──────────────────────────────────────────────────
const QUESTION_MAX_CHARS = 500;
const ANSWER_MAX_CHARS = 1000;
const EXPLANATION_MAX_CHARS = 500;
const MULTI_LINE_QUESTION_LIMIT = 3; // max line breaks in a question

/** Validate SOP rules and return an array of violation messages. */
function validateSOP(front: string, back: string, explanation?: string | null): string[] {
  const violations: string[] = [];
  if (front.length > QUESTION_MAX_CHARS)
    violations.push(`Question exceeds ${QUESTION_MAX_CHARS} character limit (${front.length}).`);
  if (back.length > ANSWER_MAX_CHARS)
    violations.push(`Answer exceeds ${ANSWER_MAX_CHARS} character limit (${back.length}).`);
  if (explanation && explanation.length > EXPLANATION_MAX_CHARS)
    violations.push(`Explanation exceeds ${EXPLANATION_MAX_CHARS} character limit (${explanation.length}).`);
  const lineBreaks = (front.match(/\n/g) || []).length;
  if (lineBreaks >= MULTI_LINE_QUESTION_LIMIT)
    violations.push(`Question has too many line breaks (${lineBreaks}). Max ${MULTI_LINE_QUESTION_LIMIT - 1} allowed.`);
  // No arbitrary HTML/styling in plain text fields
  if (/<[^>]+>/.test(front) || /<[^>]+>/.test(back))
    violations.push("HTML tags are not allowed in question or answer fields.");
  return violations;
}

const createCardSchema = z.object({
  deckId: z.string().min(1),
  front: z.string().min(1).max(QUESTION_MAX_CHARS),
  back: z.string().min(1).max(ANSWER_MAX_CHARS),
  explanation: z.string().max(EXPLANATION_MAX_CHARS).optional().nullable(),
  difficulty: z.number().int().min(0).max(4).optional().default(0),
  imageUrl: z.string().url().optional().nullable(),
  audioUrl: z.string().url().optional().nullable(),
  cardType: z.enum(["basic", "cloze"]).optional().default("basic"),
  category: z.enum(["factual", "conceptual"]).optional().default("factual"),
  clozeText: z.string().optional().nullable(),
  personalNote: z.string().optional().nullable(),
  subjectId: z.string().optional().nullable(),
  topicId: z.string().optional().nullable(),
  subtopicId: z.string().optional().nullable(),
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

    // ── SOP enforcement ─────────────────────────────────────────────
    const sopErrors = validateSOP(body.front, body.back, body.explanation);
    if (sopErrors.length > 0) {
      return reply.code(400).send({ message: "SOP violations detected", violations: sopErrors });
    }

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
        explanation: body.explanation ?? null,
        difficulty: body.difficulty ?? 0,
        imageUrl: body.imageUrl ?? null,
        audioUrl: body.audioUrl ?? null,
        cardType: body.cardType || "basic",
        category: body.category || "factual",
        clozeText,
        personalNote: body.personalNote ?? null,
        subjectId: body.subjectId ?? null,
        topicId: body.topicId ?? null,
        subtopicId: body.subtopicId ?? null,
      },
    });
    
    return { ...card, id: card.publicId, deckId: deck.publicId };
  });

  // Update a card
  const updateCardSchema = z.object({
    front: z.string().min(1).max(QUESTION_MAX_CHARS).optional(),
    back: z.string().min(1).max(ANSWER_MAX_CHARS).optional(),
    explanation: z.string().max(EXPLANATION_MAX_CHARS).optional().nullable(),
    difficulty: z.number().int().min(0).max(4).optional(),
    category: z.enum(["factual", "conceptual"]).optional(),
    clozeText: z.string().optional().nullable(),
    personalNote: z.string().optional().nullable(),
    subjectId: z.string().optional().nullable(),
    topicId: z.string().optional().nullable(),
    subtopicId: z.string().optional().nullable(),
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

    // Block editing approved cards (immutable base layer)
    if ((card as any).cardStatus === "APPROVED") {
      return reply.status(403).send({ message: "Approved cards are immutable. Create a new version instead." });
    }

    // SOP enforcement on updated content
    const newFront = body.front ?? card.front;
    const newBack = body.back ?? card.back;
    const newExplanation = body.explanation !== undefined ? body.explanation : (card as any).explanation;
    const writingErrors = [
      ...validateWriting(newFront),
      ...validateWriting(newBack),
      ...validateWriting(newExplanation ?? ""),
    ];
    if (writingErrors.length > 0) {
      return reply.code(400).send({ message: "Writing quality check failed", violations: [...new Set(writingErrors)] });
    }
    const sopErrors = validateSOP(newFront, newBack, newExplanation);
    if (sopErrors.length > 0) {
      return reply.code(400).send({ message: "SOP violations detected", violations: sopErrors });
    }

    // Snapshot current version before updating (with editedBy)
    await prisma.cardVersion.create({
      data: {
        cardId: card.id,
        front: card.front,
        back: card.back,
        clozeText: card.clozeText ?? null,
        editedBy: userId,
      },
    });

    const updated = await prisma.card.update({
      where: { id: card.id },
      data: {
        ...(body.front !== undefined && { front: body.front }),
        ...(body.back !== undefined && { back: body.back }),
        ...(body.explanation !== undefined && { explanation: body.explanation }),
        ...(body.difficulty !== undefined && { difficulty: body.difficulty }),
        ...(body.category !== undefined && { category: body.category }),
        ...(body.clozeText !== undefined && { clozeText: body.clozeText }),
        ...(body.personalNote !== undefined && { personalNote: body.personalNote }),
        ...(body.subjectId !== undefined && { subjectId: body.subjectId }),
        ...(body.topicId !== undefined && { topicId: body.topicId }),
        ...(body.subtopicId !== undefined && { subtopicId: body.subtopicId }),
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

  // ── Duplicate Detection ───────────────────────────────────────────
  // Keyword-based matching: "Similar question exists in Deck X"
  app.get("/cards/duplicates", async (req) => {
    const { question } = req.query as { question?: string };
    if (!question || question.trim().length < 5) return [];

    // Extract meaningful keywords (3+ chars, skip stop words)
    const STOP_WORDS = new Set(["the", "and", "for", "are", "but", "not", "you", "all", "can", "had", "her", "was", "one", "our", "out", "has", "his", "how", "its", "may", "new", "now", "old", "see", "way", "who", "did", "get", "let", "say", "she", "too", "use", "what", "which", "with", "from", "this", "that", "they", "been", "have", "into", "will", "most", "then", "them"]);
    const keywords = question
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, "")
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));

    if (keywords.length === 0) return [];

    // Search for cards matching any of the keywords
    const orConditions = keywords.slice(0, 5).map((kw) => ({
      front: { contains: kw },
    }));

    const matches = await prisma.card.findMany({
      where: { OR: orConditions },
      include: { deck: { select: { publicId: true, title: true } } },
      take: 10,
      orderBy: { updatedAt: "desc" },
    });

    // Score by how many keywords match
    return matches
      .map((c) => {
        const lowerFront = c.front.toLowerCase();
        const matchCount = keywords.filter((kw) => lowerFront.includes(kw)).length;
        return {
          id: c.publicId,
          front: c.front,
          deckId: c.deck.publicId,
          deckTitle: c.deck.title,
          matchScore: Math.round((matchCount / keywords.length) * 100),
        };
      })
      .filter((m) => m.matchScore >= 40)
      .sort((a, b) => b.matchScore - a.matchScore);
  });

  const COMMON_TYPOS: Record<string, string> = {
    teh: "the", recieve: "receive", recieved: "received", seperate: "separate", occured: "occurred",
    occurence: "occurrence", definately: "definitely", accomodate: "accommodate", adress: "address",
    grammer: "grammar", untill: "until", wich: "which", becuase: "because", begining: "beginning",
    commited: "committed", enviroment: "environment", goverment: "government", independant: "independent",
    neccessary: "necessary", possble: "possible", recomend: "recommend", succesful: "successful",
    transfered: "transferred", writting: "writing", alot: "a lot",
  };

  function validateWriting(text: string): string[] {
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
}
