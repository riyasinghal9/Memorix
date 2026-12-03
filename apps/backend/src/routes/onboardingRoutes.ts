import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { createHash } from "crypto";
import { prisma } from "../prisma.js";

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function onboardingRoutes(app: FastifyInstance) {
  app.get<{ Params: { token: string } }>("/onboarding/:token", async (req, reply) => {
    const record = await prisma.teamOnboarding.findUnique({ where: { inviteTokenHash: hashToken(req.params.token) } });
    if (!record) return reply.status(404).send({ message: "Invitation is invalid or has expired." });

    return {
      fullName: record.fullName,
      personalEmail: record.personalEmail,
      employeeId: record.employeeId,
      status: record.status,
      profilePhotoUrl: record.profilePhotoUrl,
    };
  });

  const employeeDetailsSchema = z.object({
    dateOfBirth: z.string().min(1),
    profilePhotoUrl: z.string().optional(),
    phoneNumber: z.string().min(1),
    currentAddress: z.string().min(1),
    permanentAddress: z.string().min(1),
    emergencyContactName: z.string().optional(),
    emergencyContactPhone: z.string().optional(),
    panNumber: z.string().min(1),
    aadhaarNumber: z.string().regex(/^\d{12}$/),
    bankAccountHolderName: z.string().min(1),
    bankAccountNumber: z.string().min(1),
    confirmBankAccountNumber: z.string().min(1),
    ifscCode: z.string().min(1),
    bankName: z.string().min(1),
  });

  app.put<{ Params: { token: string } }>("/onboarding/:token", async (req, reply) => {
    const record = await prisma.teamOnboarding.findUnique({ where: { inviteTokenHash: hashToken(req.params.token) } });
    if (!record) return reply.status(404).send({ message: "Invitation is invalid or has expired." });

    const body = employeeDetailsSchema.parse(req.body);
    if (body.bankAccountNumber !== body.confirmBankAccountNumber) {
      return reply.status(400).send({ message: "Bank account numbers do not match." });
    }

    const sensitivePayload = JSON.stringify({
      panNumber: body.panNumber,
      aadhaarNumber: body.aadhaarNumber,
      bankAccountHolderName: body.bankAccountHolderName,
      bankAccountNumber: body.bankAccountNumber,
      ifscCode: body.ifscCode,
      bankName: body.bankName,
    });
    const { createCipheriv, createHash, randomBytes } = await import("crypto");
    const key = createHash("sha256").update(process.env.TEAM_DATA_ENCRYPTION_KEY || "development-team-data-key-change-me").digest();
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    const ciphertext = Buffer.concat([cipher.update(sensitivePayload, "utf8"), cipher.final()]);
    const sensitiveEncrypted = JSON.stringify({
      iv: iv.toString("base64"),
      tag: cipher.getAuthTag().toString("base64"),
      ciphertext: ciphertext.toString("base64"),
    });

    const { panNumber: _pan, aadhaarNumber: _aadhaar, bankAccountHolderName: _holder, bankAccountNumber: _bank, confirmBankAccountNumber: _confirm, ifscCode: _ifsc, bankName: _bankName, ...safeBody } = body;
    await prisma.teamOnboarding.update({
      where: { id: record.id },
      data: { ...safeBody, sensitiveEncrypted, status: "PERSONAL_DETAILS_SUBMITTED", personalCompletedAt: new Date() } as any,
    });
    return { ok: true, status: "PERSONAL_DETAILS_SUBMITTED" };
  });

  app.post<{ Params: { token: string } }>("/onboarding/:token/photo", async (req, reply) => {
    const record = await prisma.teamOnboarding.findUnique({ where: { inviteTokenHash: hashToken(req.params.token) } });
    if (!record) return reply.status(404).send({ message: "Invitation is invalid or has expired." });

    const data = await (req as any).file?.();
    if (!data) return reply.status(400).send({ message: "No profile photo selected." });
    if (!["image/jpeg", "image/png", "image/webp"].includes(data.mimetype)) {
      return reply.status(400).send({ message: "Profile photo must be JPEG, PNG, or WebP." });
    }

    const buffer = await data.toBuffer();
    if (buffer.length > 5 * 1024 * 1024) {
      return reply.status(400).send({ message: "Profile photo must be smaller than 5 MB." });
    }

    const { writeFile, mkdir } = await import("fs/promises");
    const { join } = await import("path");
    const { randomBytes } = await import("crypto");
    const uploadsDir = join(process.cwd(), "uploads", "images");
    await mkdir(uploadsDir, { recursive: true });

    const extension = data.mimetype === "image/png" ? "png" : data.mimetype === "image/webp" ? "webp" : "jpg";
    const filename = `${randomBytes(16).toString("hex")}.${extension}`;
    await writeFile(join(uploadsDir, filename), buffer);

    const profilePhotoUrl = `/uploads/images/${filename}`;
    await prisma.teamOnboarding.update({
      where: { id: record.id },
      data: { profilePhotoUrl } as any,
    });
    return { profilePhotoUrl };
  });
}
