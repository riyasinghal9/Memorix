import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { resolveEducatorTrackId } from "../educatorTrack.js";
import { hasPermission } from "../permissions.js";
import { prisma } from "../prisma.js";

async function getUserRole(userId: string): Promise<string | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true },
  });
  return (user as any)?.role ?? null;
}

export async function taxonomyRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  // ── GET full taxonomy tree ────────────────────────────────────────
  app.get<{ Querystring: { educatorTrackId?: string } }>("/taxonomy", async (req) => {
    const userId = (req.user as any).sub as string;
    const role = await getUserRole(userId);
    const educatorTrackId = await resolveEducatorTrackId(req.query?.educatorTrackId, userId, role);

    const subjects = await prisma.subject.findMany({
      where: { educatorTrackId },
      include: {
        topics: {
          include: { subtopics: { orderBy: { name: "asc" } } },
          orderBy: { name: "asc" },
        },
      },
      orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
    });
    return subjects;
  });

  // ── Clone taxonomy from another educator track ───────────────────
  const cloneTaxonomySchema = z.object({
    sourceEducatorTrackId: z.string().min(1),
    targetEducatorTrackId: z.string().min(1),
  });

  app.post("/taxonomy/clone", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    if (!(await hasPermission(userId, "canManageTaxonomy"))) {
      return reply.status(403).send({ message: "Missing permission to manage taxonomy." });
    }

    const body = cloneTaxonomySchema.parse(req.body);
    if (body.sourceEducatorTrackId === body.targetEducatorTrackId) {
      return reply.status(400).send({ message: "Source and target educator tracks must be different." });
    }

    const sourceSubjects = await prisma.subject.findMany({
      where: { educatorTrackId: body.sourceEducatorTrackId },
      include: {
        topics: {
          include: { subtopics: true },
        },
      },
      orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
    });

    let subjectsCreated = 0;
    let topicsCreated = 0;
    let subtopicsCreated = 0;

    for (const srcSub of sourceSubjects) {
      let targetSub = await prisma.subject.findFirst({
        where: { educatorTrackId: body.targetEducatorTrackId, name: srcSub.name },
      });
      if (!targetSub) {
        targetSub = await prisma.subject.create({
          data: {
            name: srcSub.name,
            displayOrder: srcSub.displayOrder,
            educatorTrackId: body.targetEducatorTrackId,
          },
        });
        subjectsCreated += 1;
      }

      for (const srcTopic of srcSub.topics) {
        let targetTopic = await prisma.topic.findFirst({
          where: { subjectId: targetSub.id, name: srcTopic.name },
        });
        if (!targetTopic) {
          targetTopic = await prisma.topic.create({
            data: { name: srcTopic.name, subjectId: targetSub.id },
          });
          topicsCreated += 1;
        }

        for (const srcSubtopic of srcTopic.subtopics) {
          const existingSubtopic = await prisma.subtopic.findFirst({
            where: { topicId: targetTopic.id, name: srcSubtopic.name },
          });
          if (!existingSubtopic) {
            await prisma.subtopic.create({
              data: { name: srcSubtopic.name, topicId: targetTopic.id },
            });
            subtopicsCreated += 1;
          }
        }
      }
    }

    return { ok: true, subjectsCreated, topicsCreated, subtopicsCreated };
  });

  // ── Subjects ──────────────────────────────────────────────────────
  const subjectSchema = z.object({
    name: z.string().min(1).max(100).transform((v) => v.trim()),
    educatorTrackId: z.string().min(1).optional(),
  });

  app.post("/taxonomy/subjects", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    if (!(await hasPermission(userId, "canManageTaxonomy"))) {
      return reply.status(403).send({ message: "Missing permission to manage taxonomy." });
    }
    const role = await getUserRole(userId);

    const body = subjectSchema.parse(req.body);
    const educatorTrackId = await resolveEducatorTrackId(body.educatorTrackId, userId, role);
    const existing = await prisma.subject.findFirst({
      where: { educatorTrackId, name: body.name },
    });
    if (existing) return reply.status(409).send({ message: "Subject already exists for this educator.", subject: existing });

    const subject = await prisma.subject.create({
      data: { name: body.name, educatorTrackId },
    });
    return subject;
  });

  app.delete<{ Params: { subjectId: string } }>("/taxonomy/subjects/:subjectId", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    if (!(await hasPermission(userId, "canManageTaxonomy"))) {
      return reply.status(403).send({ message: "Missing permission to manage taxonomy." });
    }

    const { subjectId } = req.params;
    await prisma.subject.delete({ where: { id: subjectId } });
    return { ok: true };
  });

  // ── Topics ────────────────────────────────────────────────────────
  const topicSchema = z.object({
    name: z.string().min(1).max(100).transform((v) => v.trim()),
    subjectId: z.string().min(1),
  });

  app.post("/taxonomy/topics", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    if (!(await hasPermission(userId, "canManageTaxonomy"))) {
      return reply.status(403).send({ message: "Missing permission to manage taxonomy." });
    }

    const body = topicSchema.parse(req.body);
    const subject = await prisma.subject.findUnique({ where: { id: body.subjectId } });
    if (!subject) return reply.status(404).send({ message: "Subject not found." });

    const existing = await prisma.topic.findFirst({
      where: { subjectId: body.subjectId, name: body.name },
    });
    if (existing) return reply.status(409).send({ message: "Topic already exists under this subject.", topic: existing });

    const topic = await prisma.topic.create({
      data: { name: body.name, subjectId: body.subjectId },
    });
    return topic;
  });

  app.delete<{ Params: { topicId: string } }>("/taxonomy/topics/:topicId", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    if (!(await hasPermission(userId, "canManageTaxonomy"))) {
      return reply.status(403).send({ message: "Missing permission to manage taxonomy." });
    }

    const { topicId } = req.params;
    await prisma.topic.delete({ where: { id: topicId } });
    return { ok: true };
  });

  // ── Subtopics ─────────────────────────────────────────────────────
  const subtopicSchema = z.object({
    name: z.string().min(1).max(100).transform((v) => v.trim()),
    topicId: z.string().min(1),
  });

  app.post("/taxonomy/subtopics", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    if (!(await hasPermission(userId, "canManageTaxonomy"))) {
      return reply.status(403).send({ message: "Missing permission to manage taxonomy." });
    }

    const body = subtopicSchema.parse(req.body);
    const topic = await prisma.topic.findUnique({ where: { id: body.topicId } });
    if (!topic) return reply.status(404).send({ message: "Topic not found." });

    const existing = await prisma.subtopic.findFirst({
      where: { topicId: body.topicId, name: body.name },
    });
    if (existing) return reply.status(409).send({ message: "Subtopic already exists under this topic.", subtopic: existing });

    const subtopic = await prisma.subtopic.create({
      data: { name: body.name, topicId: body.topicId },
    });
    return subtopic;
  });

  app.delete<{ Params: { subtopicId: string } }>("/taxonomy/subtopics/:subtopicId", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    if (!(await hasPermission(userId, "canManageTaxonomy"))) {
      return reply.status(403).send({ message: "Missing permission to manage taxonomy." });
    }

    const { subtopicId } = req.params;
    await prisma.subtopic.delete({ where: { id: subtopicId } });
    return { ok: true };
  });
}
