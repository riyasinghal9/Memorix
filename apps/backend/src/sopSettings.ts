import { z } from "zod";
import { normalizeCardBuilderConfig, type CardBuilderConfig, type SopSettings } from "@flashcards/shared";
import { prisma } from "./prisma.js";

const slugString = z.string().min(1).max(64);
const labelString = z.string().min(1).max(120);
const descriptionString = z.string().max(300);

export const cardBuilderConfigSchema = z.object({
  cognitiveTags: z.array(z.object({
    value: slugString,
    label: labelString,
    description: descriptionString,
    defaultForgetability: z.number().int().min(0).max(4),
  })).min(1).max(40),
  memoryBehaviorTags: z.array(z.object({
    value: slugString,
    label: labelString,
    description: descriptionString,
    forgetabilityDelta: z.number().int().min(-4).max(4),
  })).max(50),
  difficultyTags: z.array(z.object({
    value: slugString,
    label: labelString,
    defaultDifficulty: z.number().int().min(0).max(4),
  })).max(30),
  challengeTags: z.array(z.object({
    value: slugString,
    label: labelString,
    description: descriptionString,
    difficultyDelta: z.number().int().min(-2).max(4),
  })).max(30),
  examRelevanceTags: z.array(z.object({
    value: slugString,
    label: labelString,
    repeatWeight: z.number().int().min(0).max(30),
  })).max(60),
  pyqExams: z.array(z.object({
    value: slugString,
    label: labelString,
    hasMonths: z.boolean().optional(),
  })).min(1).max(30),
  pyqMinYear: z.number().int().min(1970).max(2035),
  enabledCardTypes: z.array(z.enum(["basic", "cloze", "image", "flowchart", "table", "case_stem"])).min(1),
  requireReference: z.boolean(),
  requireExplanation: z.boolean(),
  requireDifficultyTag: z.boolean(),
  enableDuplicateWarning: z.boolean(),
  enableImageOcclusion: z.boolean(),
  repeatLevelThresholds: z.tuple([
    z.number().int().min(0).max(100),
    z.number().int().min(0).max(100),
    z.number().int().min(0).max(100),
  ]),
  visualStyle: z.object({
    fontFamily: z.enum(["system-sans", "inter", "serif", "mono"]),
    questionFontSize: z.number().int().min(12).max(28),
    answerFontSize: z.number().int().min(12).max(26),
    explanationFontSize: z.number().int().min(11).max(22),
    richMediaFontSize: z.number().int().min(10).max(20),
    lineHeight: z.number().min(1.15).max(2.0),
    richMediaFrameHeight: z.number().int().min(220).max(560),
    normalizePastedText: z.boolean(),
  }).optional(),
  cardTypeRules: z.object({
    imageMaxMasks: z.number().int().min(1).max(20),
    imageRequireAtLeastOneMask: z.boolean(),
    imageDefaultRevealMode: z.enum(["single", "all"]),
    clozeMaxBlanks: z.number().int().min(1).max(10),
    tableMaxRows: z.number().int().min(2).max(15),
    tableMaxCols: z.number().int().min(2).max(10),
    flowchartMaxNodes: z.number().int().min(2).max(20),
    caseStemMaxChars: z.number().int().min(200).max(5000),
  }).optional(),
  enforcement: z.object({
    mode: z.enum(["block", "warn"]),
    autoCorrectOnBlurOrSave: z.boolean(),
    minReferenceChars: z.number().int().min(0).max(100),
    medicalExceptionTerms: z.array(z.string().max(64)).max(100),
  }).optional(),
});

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
  builderConfig: cardBuilderConfigSchema.optional(),
});

export async function getSopSettings(): Promise<SopSettings> {
  const settings = await prisma.sopConfiguration.findUnique({ where: { id: "global" } });
  if (!settings) throw new Error("SOP settings are missing from the database.");
  const { id: _id, updatedAt: _updatedAt, builderConfig, ...values } = settings as any;
  return {
    ...values,
    builderConfig: normalizeCardBuilderConfig(builderConfig as Partial<CardBuilderConfig> | null),
  };
}
