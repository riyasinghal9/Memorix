import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../prisma.js";

const ADMIN_ROLES = ["ADMIN", "CONTENT_LEAD"];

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
  app.get("/taxonomy", async () => {
    const subjects = await prisma.subject.findMany({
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

  // ── Subjects ──────────────────────────────────────────────────────
  const subjectSchema = z.object({ name: z.string().min(1).max(100).transform((v) => v.trim()) });

  app.post("/taxonomy/subjects", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const role = await getUserRole(userId);
    if (!role || !ADMIN_ROLES.includes(role)) {
      return reply.status(403).send({ message: "Only admins and content leads can manage taxonomy." });
    }

    const body = subjectSchema.parse(req.body);
    const existing = await prisma.subject.findUnique({ where: { name: body.name } });
    if (existing) return reply.status(409).send({ message: "Subject already exists.", subject: existing });

    const subject = await prisma.subject.create({ data: { name: body.name } });
    return subject;
  });

  app.delete<{ Params: { subjectId: string } }>("/taxonomy/subjects/:subjectId", async (req, reply) => {
    const userId = (req.user as any).sub as string;
    const role = await getUserRole(userId);
    if (!role || !ADMIN_ROLES.includes(role)) {
      return reply.status(403).send({ message: "Only admins and content leads can manage taxonomy." });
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
    const role = await getUserRole(userId);
    if (!role || !ADMIN_ROLES.includes(role)) {
      return reply.status(403).send({ message: "Only admins and content leads can manage taxonomy." });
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
    const role = await getUserRole(userId);
    if (!role || !ADMIN_ROLES.includes(role)) {
      return reply.status(403).send({ message: "Only admins and content leads can manage taxonomy." });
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
    const role = await getUserRole(userId);
    if (!role || !ADMIN_ROLES.includes(role)) {
      return reply.status(403).send({ message: "Only admins and content leads can manage taxonomy." });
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
    const role = await getUserRole(userId);
    if (!role || !ADMIN_ROLES.includes(role)) {
      return reply.status(403).send({ message: "Only admins and content leads can manage taxonomy." });
    }

    const { subtopicId } = req.params;
    await prisma.subtopic.delete({ where: { id: subtopicId } });
    return { ok: true };
  });
}
