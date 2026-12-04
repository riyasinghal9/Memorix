import { z } from "zod";
import type { SopSettings } from "@flashcards/shared";
import { prisma } from "./prisma.js";

export const sopSettingsSchema = z.object({
  questionMaxChars: z.number().int().min(1).max(5000),
  answerMaxChars: z.number().int().min(1).max(5000),
  explanationMaxChars: z.number().int().min(0).max(5000),
  questionMaxLineBreaks: z.number().int().min(0).max(20),
  endingPunctuationMinChars: z.number().int().min(1).max(1000),
  disallowHtml: z.boolean(),
  checkRepeatedSpaces: z.boolean(),
  checkPunctuationSpacing: z.boolean(),
  requireCapitalizedStart: z.boolean(),
  checkRepeatedWords: z.boolean(),
  checkCommonTypos: z.boolean(),
  requireEndingPunctuation: z.boolean(),
});

export async function getSopSettings(): Promise<SopSettings> {
  const settings = await prisma.sopConfiguration.findUnique({ where: { id: "global" } });
  if (!settings) throw new Error("SOP settings are missing from the database.");
  const { id: _id, updatedAt: _updatedAt, ...values } = settings;
  return values;
}
