import "./types.js"; // Import types for FastifyInstance extension
import * as Sentry from "@sentry/node";
import Fastify from "fastify";
import cors from "@fastify/cors";
import jwt from "@fastify/jwt";
import multipart from "@fastify/multipart";
import fastifyStatic from "@fastify/static";
import rateLimit from "@fastify/rate-limit";
import { ZodError } from "zod";
import { env } from "./env.js";
import { prisma } from "./prisma.js";

// Initialize Sentry early so errors during startup are captured
if (env.SENTRY_DSN) {
  Sentry.init({ dsn: env.SENTRY_DSN, tracesSampleRate: 0.1 });
}

import { authRoutes } from "./routes/authRoutes.js";
import { deckRoutes } from "./routes/deckRoutes.js";
import { cardRoutes } from "./routes/cardRoutes.js";
import { reviewRoutes } from "./routes/reviewRoutes.js";
import { progressRoutes } from "./routes/progressRoutes.js";
import { deckSharingRoutes } from "./routes/deckSharingRoutes.js";
import { cardMediaRoutes } from "./routes/cardMediaRoutes.js";
import { userRoutes } from "./routes/userRoutes.js";
import { dashboardRoutes } from "./routes/dashboardRoutes.js";
import { tagRoutes } from "./routes/tagRoutes.js";
import { commentRoutes } from "./routes/commentRoutes.js";
import { achievementRoutes } from "./routes/achievementRoutes.js";
import { contentRoutes } from "./routes/contentRoutes.js";
import { bookmarkRoutes } from "./routes/bookmarkRoutes.js";
import { taxonomyRoutes } from "./routes/taxonomyRoutes.js";
import { onboardingRoutes } from "./routes/onboardingRoutes.js";
import { startCronJobs } from "./cron.js";
import { join } from "path";

declare module "@fastify/jwt" {
  interface FastifyJWT {
    payload: { sub: string };
    user: { sub: string };
  }
}

const app = Fastify({ logger: true });

// Register plugins first
await app.register(cors, { origin: true });
await app.register(rateLimit, {
  global: true,
  max: 100,            // 100 requests per minute per IP
  timeWindow: "1 minute",
  errorResponseBuilder: () => ({
    message: "Too many requests. Please slow down.",
  }),
});
await app.register(jwt, { secret: env.JWT_SECRET });
await app.register(multipart, { limits: { fileSize: 10 * 1024 * 1024 } }); // 10MB limit
await app.register(fastifyStatic, {
  root: join(process.cwd(), "uploads"),
  prefix: "/uploads/",
});

app.decorate("authenticate", async function (request: any, reply: any) {
  try {
    await request.jwtVerify();
    const userId = (request.user as any)?.sub as string | undefined;
    if (userId) {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { isActive: true } as any,
      });
      if (user && (user as any).isActive === false) {
        return reply.status(403).send({ message: "Your account has been suspended. Contact an administrator." });
      }
    }
  } catch (err) {
    reply.send(err);
  }
});

// Global error handler — turn Zod validation errors into 400s
app.setErrorHandler((error, _request, reply) => {
  if (error instanceof ZodError) {
    const messages = error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
    return reply.status(400).send({ message: messages.join("; ") });
  }
  const statusCode = error.statusCode ?? 500;
  if (statusCode >= 500) {
    Sentry.captureException(error);
  }
  reply.status(statusCode).send({ message: error.message });
});

app.get("/health", async () => ({ ok: true }));
await app.register(authRoutes);
await app.register(deckRoutes);
await app.register(cardRoutes);
await app.register(reviewRoutes);
await app.register(progressRoutes);
await app.register(deckSharingRoutes);
await app.register(cardMediaRoutes);
await app.register(userRoutes);
await app.register(dashboardRoutes);
await app.register(tagRoutes);
await app.register(commentRoutes);
await app.register(achievementRoutes);
await app.register(contentRoutes);
await app.register(bookmarkRoutes);
await app.register(taxonomyRoutes);
await app.register(onboardingRoutes);

await app.listen({ port: env.PORT, host: "0.0.0.0" });

startCronJobs();


