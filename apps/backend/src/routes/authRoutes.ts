import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { randomBytes } from "crypto";
import { prisma } from "../prisma.js";
import { hashPassword, verifyPassword } from "../auth.js";
import bcryptjs from "bcryptjs";
import { sendWelcomeEmail, sendPasswordResetEmail, sendVerificationEmail } from "../email.js";
import { sendOtpSms } from "../sms.js";
import { env } from "../env.js";

const REFRESH_TOKEN_EXPIRY_DAYS = 90;
const RESET_TOKEN_EXPIRY_MINUTES = 15;
const VERIFY_TOKEN_EXPIRY_HOURS = 24;
const OTP_EXPIRY_MINUTES = 10;
const OTP_MAX_ATTEMPTS = 5;

async function generateRefreshToken(userId: string): Promise<string> {
  const plainToken = randomBytes(32).toString("hex");
  const tokenHash = await bcryptjs.hash(plainToken, 10);
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_EXPIRY_DAYS * 24 * 60 * 60 * 1000);
  await prisma.refreshToken.create({ data: { userId, tokenHash, expiresAt } });
  return plainToken;
}

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  displayName: z.string().min(1).optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function authRoutes(app: FastifyInstance) {
  app.post("/auth/register", { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (req, reply) => {
    const body = registerSchema.parse(req.body);
    const existing = await prisma.user.findUnique({ where: { email: body.email } });
    if (existing) return reply.code(409).send({ message: "Email already exists" });

    const passwordHash = await hashPassword(body.password);
    const unsubscribeToken = randomBytes(24).toString("hex");
    const user = await prisma.user.create({
      data: {
        email: body.email,
        passwordHash,
        displayName: body.displayName ?? null,
        unsubscribeToken,
      },
      select: { id: true, email: true, displayName: true, tier: true, unsubscribeToken: true },
    });

    const token = await reply.jwtSign({ sub: user.id }, { expiresIn: "30d" });
    const refreshToken = await generateRefreshToken(user.id);
    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } as any }).catch(() => {});

    // Generate email verification token
    const plainVerifyToken = randomBytes(32).toString("hex");
    const verifyTokenHash = await bcryptjs.hash(plainVerifyToken, 10);
    const verifyExpiresAt = new Date(Date.now() + VERIFY_TOKEN_EXPIRY_HOURS * 60 * 60 * 1000);
    await prisma.emailVerificationToken.create({
      data: { userId: user.id, tokenHash: verifyTokenHash, expiresAt: verifyExpiresAt },
    });
    const verifyLink = `${env.APP_BASE_URL}/auth/verify-email?token=${plainVerifyToken}`;

    // Fire-and-forget emails
    sendVerificationEmail(user.email, user.displayName, verifyLink).catch(() => {});
    sendWelcomeEmail(user.email, user.displayName, user.unsubscribeToken ?? undefined).catch(() => {});

    return { token, refreshToken, user: { id: user.id, email: user.email, displayName: user.displayName, tier: user.tier } };
  });

  app.post("/auth/login", { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (req, reply) => {
    const body = loginSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email: body.email } });
    if (!user) return reply.code(401).send({ message: "Invalid credentials" });
    if (user.isActive === false) {
      return reply.code(403).send({ message: "Your account has been suspended. Contact an administrator." });
    }

    const ok = await verifyPassword(body.password, user.passwordHash);
    if (!ok) return reply.code(401).send({ message: "Invalid credentials" });

    // If 2FA is enabled (phone number set), send OTP and require verification
    if (user.phoneNumber) {
      const otp = String(Math.floor(100000 + Math.random() * 900000)); // 6-digit OTP
      const otpHash = await bcryptjs.hash(otp, 10);
      const sessionToken = randomBytes(32).toString("hex");
      const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);
      await prisma.otpToken.create({ data: { userId: user.id, otpHash, sessionToken, expiresAt } });
      sendOtpSms(user.phoneNumber, otp).catch(() => {});
      return { requiresOtp: true, sessionToken };
    }

    const token = await reply.jwtSign({ sub: user.id }, { expiresIn: "30d" });
    const refreshToken = await generateRefreshToken(user.id);
    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } as any }).catch(() => {});

    return {
      token,
      refreshToken,
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        tier: user.tier,
        role: (user as any).role ?? "STUDENT",
      },
    };
  });

  // Returns the current user's profile including role — used by dashboard on load
  app.get("/auth/me", async (req, reply) => {
    await req.jwtVerify();
    const userId = (req.user as any).sub as string;
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, displayName: true, tier: true, role: true },
    });
    if (!user) return reply.code(404).send({ message: "User not found" });
    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      tier: user.tier,
      role: (user as any).role ?? "STUDENT",
    };
  });

  // Refresh access token using a valid refresh token
  app.post("/auth/refresh", { config: { rateLimit: { max: 5, timeWindow: "1 minute" } } }, async (req, reply) => {
    const body = z.object({ refreshToken: z.string().min(1) }).parse(req.body);

    // Find all unexpired refresh tokens — scan to find the matching hash
    const candidates = await prisma.refreshToken.findMany({
      where: { expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    let matched: typeof candidates[0] | null = null;
    for (const candidate of candidates) {
      const ok = await bcryptjs.compare(body.refreshToken, candidate.tokenHash);
      if (ok) { matched = candidate; break; }
    }

    if (!matched) return reply.code(401).send({ message: "Invalid or expired refresh token" });

    const token = await reply.jwtSign({ sub: matched.userId }, { expiresIn: "30d" });
    return { token };
  });

  // Invalidate refresh token (logout)
  app.post("/auth/logout", async (req, reply) => {
    const body = z.object({ refreshToken: z.string().optional() }).parse(req.body ?? {});
    if (!body.refreshToken) return { ok: true };
    const candidates = await prisma.refreshToken.findMany({
      where: { expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    for (const candidate of candidates) {
      const ok = await bcryptjs.compare(body.refreshToken, candidate.tokenHash);
      if (ok) {
        await prisma.refreshToken.delete({ where: { id: candidate.id } });
        break;
      }
    }

    return { ok: true };
  });

  // Request password reset
  app.post("/auth/forgot-password", { config: { rateLimit: { max: 3, timeWindow: "1 minute" } } }, async (req, reply) => {
    const body = z.object({ email: z.string().email() }).parse(req.body);
    // Always return ok to avoid email enumeration
    const user = await prisma.user.findUnique({ where: { email: body.email } });
    if (user) {
      const plainToken = randomBytes(32).toString("hex");
      const tokenHash = await bcryptjs.hash(plainToken, 10);
      const expiresAt = new Date(Date.now() + RESET_TOKEN_EXPIRY_MINUTES * 60 * 1000);
      await prisma.passwordResetToken.create({ data: { userId: user.id, tokenHash, expiresAt } });

      const resetLink = `${env.APP_BASE_URL}/reset-password?token=${plainToken}`;
      sendPasswordResetEmail(user.email, resetLink, RESET_TOKEN_EXPIRY_MINUTES).catch(() => {});
    }
    return { ok: true };
  });

  // Reset password with token
  app.post("/auth/reset-password", async (req, reply) => {
    const body = z.object({
      token: z.string().min(1),
      newPassword: z.string().min(8),
    }).parse(req.body);
    const candidates = await prisma.passwordResetToken.findMany({
      where: { used: false, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    let matched: typeof candidates[0] | null = null;
    for (const candidate of candidates) {
      const ok = await bcryptjs.compare(body.token, candidate.tokenHash);
      if (ok) { matched = candidate; break; }
    }

    if (!matched) return reply.code(400).send({ message: "Invalid or expired reset token" });

    const newHash = await hashPassword(body.newPassword);
    await prisma.$transaction([
      prisma.passwordResetToken.update({ where: { id: matched.id }, data: { used: true } }),
      prisma.user.update({ where: { id: matched.userId }, data: { passwordHash: newHash } }),
    ]);

    return { ok: true, message: "Password updated successfully" };
  });

  // Verify 2FA OTP after login
  app.post("/auth/verify-otp", { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (req, reply) => {
    const body = z.object({
      sessionToken: z.string().min(1),
      otp: z.string().length(6),
    }).parse(req.body);

    const record = await prisma.otpToken.findUnique({ where: { sessionToken: body.sessionToken } });
    if (!record || record.used || record.expiresAt < new Date()) {
      return reply.code(400).send({ message: "Invalid or expired session. Please log in again." });
    }
    if (record.attempts >= OTP_MAX_ATTEMPTS) {
      await prisma.otpToken.update({ where: { id: record.id }, data: { used: true } });
      return reply.code(400).send({ message: "Too many incorrect attempts. Please log in again." });
    }
    const isValid = await bcryptjs.compare(body.otp, record.otpHash);

    if (!isValid) {
      await prisma.otpToken.update({ where: { id: record.id }, data: { attempts: { increment: 1 } } });
      const remaining = OTP_MAX_ATTEMPTS - (record.attempts + 1);
      return reply.code(401).send({ message: `Incorrect code. ${remaining} attempt${remaining !== 1 ? "s" : ""} remaining.` });
    }

    await prisma.otpToken.update({ where: { id: record.id }, data: { used: true } });
    const user = await prisma.user.findUnique({ where: { id: record.userId } });
    if (!user) return reply.code(404).send({ message: "User not found" });

    const token = await reply.jwtSign({ sub: user.id }, { expiresIn: "30d" });
    const refreshToken = await generateRefreshToken(user.id);
    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } as any }).catch(() => {});
    return {
      token,
      refreshToken,
      user: { id: user.id, email: user.email, displayName: user.displayName, tier: user.tier },
    };
  });

  // Resend OTP — invalidates old one, generates a new session token
  app.post("/auth/resend-otp", { config: { rateLimit: { max: 3, timeWindow: "1 minute" } } }, async (req, reply) => {
    const body = z.object({ sessionToken: z.string().min(1) }).parse(req.body);

    const record = await prisma.otpToken.findUnique({ where: { sessionToken: body.sessionToken } });
    if (!record || record.used || record.expiresAt < new Date()) {
      return reply.code(400).send({ message: "Invalid or expired session. Please log in again." });
    }

    const user = await prisma.user.findUnique({ where: { id: record.userId } });
    if (!user?.phoneNumber) return reply.code(400).send({ message: "No phone number on file." });

    // Invalidate old OTP
    await prisma.otpToken.update({ where: { id: record.id }, data: { used: true } });

    // Generate new OTP
    const otp = String(Math.floor(100000 + Math.random() * 900000));
    const otpHash = await bcryptjs.hash(otp, 10);
    const newSessionToken = randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);
    await prisma.otpToken.create({ data: { userId: user.id, otpHash, sessionToken: newSessionToken, expiresAt } });
    sendOtpSms(user.phoneNumber, otp).catch(() => {});

    return { ok: true, sessionToken: newSessionToken };
  });

  // Verify email address using token from verification email
  app.get("/auth/verify-email", async (req, reply) => {
    const query = z.object({ token: z.string().min(1) }).parse(req.query);

    const candidates = await prisma.emailVerificationToken.findMany({
      where: { used: false, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    let matched: typeof candidates[0] | null = null;
    for (const candidate of candidates) {
      const ok = await bcryptjs.compare(query.token, candidate.tokenHash);
      if (ok) { matched = candidate; break; }
    }

    if (!matched) return reply.code(400).send({ message: "Invalid or expired verification link" });

    await prisma.$transaction([
      prisma.emailVerificationToken.update({ where: { id: matched.id }, data: { used: true } }),
      prisma.user.update({ where: { id: matched.userId }, data: { emailVerified: true } }),
    ]);

    return { ok: true, message: "Email verified successfully" };
  });

  // One-click unsubscribe from marketing/activity emails
  app.get("/auth/unsubscribe", async (req, reply) => {
    const query = z.object({ token: z.string().min(1) }).parse(req.query);
    const user = await prisma.user.findFirst({ where: { unsubscribeToken: query.token } });
    if (!user) return reply.code(400).send({ message: "Invalid unsubscribe token" });

    await prisma.user.update({
      where: { id: user.id },
      data: { emailUnsubscribed: true },
    });

    return { ok: true, message: "You have been unsubscribed from email updates" };
  });
}
