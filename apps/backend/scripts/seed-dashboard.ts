/**
 * Seed script for dashboard demo data.
 *
 * Creates sample users, decks, cards, and realistic review events
 * so the teacher dashboard has meaningful data to display.
 *
 * Usage: npx tsx scripts/seed-dashboard.ts
 */

import { PrismaClient } from "@prisma/client";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import bcrypt from "bcryptjs";
import path from "path";

const dbPath = path.resolve(process.cwd(), "prisma", "dev.db");
const adapter = new PrismaLibSql({ url: `file:${dbPath}` });
const prisma = new PrismaClient({ adapter });

const GRADES = [1, 3, 4, 5] as const; // Again, Hard, Good, Easy
const STUDENT_COUNT = 8;

function randomGrade(
  bias: "easy" | "moderate" | "hard"
): (typeof GRADES)[number] {
  const r = Math.random();
  if (bias === "easy") {
    if (r < 0.05) return 1;
    if (r < 0.1) return 3;
    if (r < 0.5) return 4;
    return 5;
  } else if (bias === "moderate") {
    if (r < 0.2) return 1;
    if (r < 0.4) return 3;
    if (r < 0.8) return 4;
    return 5;
  } else {
    if (r < 0.45) return 1;
    if (r < 0.7) return 3;
    if (r < 0.9) return 4;
    return 5;
  }
}

function randomLatency(
  grade: number
): number {
  const base = grade === 1 ? 6000 : grade === 3 ? 4000 : grade === 4 ? 2000 : 800;
  return Math.round(base + Math.random() * 2000);
}

async function main() {
  console.log("🌱 Seeding dashboard demo data...\n");

  // Create dashboard login accounts (one per non-student role)
  const adminHash = await bcrypt.hash("admin123", 12);
  const admin = await prisma.user.upsert({
    where: { email: "admin@memorix.app" },
    update: {},
    create: {
      email: "admin@memorix.app",
      passwordHash: adminHash,
      displayName: "Admin User",
      tier: "PRO",
      role: "ADMIN",
    },
  });
  console.log(`✅ Admin: ${admin.email} (password: admin123)`);

  const contentLeadHash = await bcrypt.hash("content123", 12);
  const contentLead = await prisma.user.upsert({
    where: { email: "contentlead@memorix.app" },
    update: {},
    create: {
      email: "contentlead@memorix.app",
      passwordHash: contentLeadHash,
      displayName: "Content Lead",
      tier: "PRO",
      role: "CONTENT_LEAD",
    },
  });
  console.log(`✅ Content Lead: ${contentLead.email} (password: content123)`);

  const creatorHash = await bcrypt.hash("creator123", 12);
  const creator = await prisma.user.upsert({
    where: { email: "creator@memorix.app" },
    update: {},
    create: {
      email: "creator@memorix.app",
      passwordHash: creatorHash,
      displayName: "Creator User",
      tier: "PRO",
      role: "CREATOR",
    },
  });
  console.log(`✅ Creator: ${creator.email} (password: creator123)`);

  // Create student accounts
  const students = [];
  for (let i = 1; i <= STUDENT_COUNT; i++) {
    const hash = await bcrypt.hash("student123", 12);
    const student = await prisma.user.upsert({
      where: { email: `student${i}@memorix.app` },
      update: {},
      create: {
        email: `student${i}@memorix.app`,
        passwordHash: hash,
        displayName: `Student ${i}`,
        tier: "FREE",
      },
    });
    students.push(student);
  }
  console.log(`✅ Created ${students.length} student accounts`);

  // Create decks with medical topics
  const deckData = [
    {
      title: "Pathology — Hematology",
      description: "Blood disorders and hematological concepts",
      cards: [
        { front: "Most specific test for iron deficiency anemia?", back: "Serum ferritin" },
        { front: "What is the hallmark finding of megaloblastic anemia?", back: "Hypersegmented neutrophils" },
        { front: "Name the type of anemia caused by B12 deficiency", back: "Megaloblastic (macrocytic) anemia" },
        { front: "What is sickle cell trait (HbAS)?", back: "Carrier state — one normal and one sickle hemoglobin gene" },
        { front: "Target cells are seen in which conditions?", back: "Thalassemia, liver disease, HbC disease, post-splenectomy" },
        { front: "What causes aplastic anemia?", back: "Bone marrow failure — drugs (chloramphenicol), radiation, viruses" },
      ],
    },
    {
      title: "Pharmacology — Antiarrhythmics",
      description: "Antiarrhythmic drug classes and mechanisms",
      cards: [
        { front: "Class I antiarrhythmics mechanism?", back: "Na+ channel blockers" },
        { front: "Class II antiarrhythmics are?", back: "Beta-blockers" },
        { front: "Class III antiarrhythmics mechanism?", back: "K+ channel blockers — prolong repolarization" },
        { front: "Name a Class IC antiarrhythmic drug", back: "Flecainide" },
        { front: "Side effect of Amiodarone (Class III)?", back: "Pulmonary fibrosis, thyroid dysfunction, corneal deposits" },
        { front: "Which antiarrhythmic causes torsades de pointes?", back: "Class III drugs (especially sotalol, dofetilide)" },
      ],
    },
    {
      title: "Physiology — Renal",
      description: "Renal tubular acidosis and kidney physiology",
      cards: [
        { front: "SIADH diagnostic criteria?", back: "Hyponatremia, concentrated urine, decreased serum osmolality" },
        { front: "Type 1 RTA defect location?", back: "Distal tubule — cannot secrete H+" },
        { front: "Type 2 RTA defect location?", back: "Proximal tubule — cannot reabsorb HCO3-" },
        { front: "Normal anion gap?", back: "8-12 mEq/L" },
        { front: "CSF findings in TB meningitis?", back: "Lymphocytic pleocytosis, high protein, low glucose" },
        { front: "Horner syndrome causes?", back: "Pancoast tumor, carotid dissection, lateral medullary syndrome" },
        { front: "Acid-base compensation rules?", back: "Winter's formula for metabolic acidosis: expected pCO2 = 1.5[HCO3] + 8 ± 2" },
      ],
    },
    {
      title: "Biochemistry — Tumor Markers",
      description: "Tumor markers and their clinical significance",
      cards: [
        { front: "CEA is a marker for?", back: "Colorectal cancer (also pancreatic, gastric)" },
        { front: "AFP is elevated in?", back: "Hepatocellular carcinoma, yolk sac tumors" },
        { front: "CA-125 marker is associated with?", back: "Ovarian cancer" },
        { front: "PSA is specific to which organ?", back: "Prostate" },
        { front: "HCG is a marker for?", back: "Choriocarcinoma, testicular germ cell tumors" },
      ],
    },
  ];

  const decks = [];
  for (const dd of deckData) {
    let deck = await prisma.deck.findFirst({
      where: { title: dd.title, ownerUserId: creator.id },
    });
    if (!deck) {
      deck = await prisma.deck.create({
        data: {
          title: dd.title,
          description: dd.description,
          ownerUserId: creator.id,
          isPublicCatalog: true,
          tierRequired: "FREE",
        },
      });
    }

    const cards = [];
    for (const cd of dd.cards) {
      let card = await prisma.card.findFirst({
        where: { deckId: deck.id, front: cd.front },
      });
      if (!card) {
        card = await prisma.card.create({
          data: { deckId: deck.id, front: cd.front, back: cd.back },
        });
      }
      cards.push(card);
    }
    decks.push({ deck, cards });
  }
  console.log(`✅ Created ${decks.length} decks with ${decks.reduce((s, d) => s + d.cards.length, 0)} cards`);

  // Difficulty bias per deck (to create realistic weakness patterns)
  const deckBiases: Array<"easy" | "moderate" | "hard"> = [
    "moderate",
    "hard",    // Antiarrhythmics — hardest topic
    "hard",    // Renal — also hard
    "easy",    // Tumor markers — easier
  ];

  // Generate review events over last 30 days
  const now = Date.now();
  let eventCount = 0;

  // Delete existing review events to avoid duplicates on re-run
  await prisma.reviewEvent.deleteMany({});
  console.log("🗑️  Cleared existing review events");

  for (let si = 0; si < students.length; si++) {
    const student = students[si];
    // Each student has slightly different bias
    const studentBiasOffset = si < 3 ? "easy" : si < 6 ? "moderate" : "hard";

    for (let di = 0; di < decks.length; di++) {
      const { deck, cards } = decks[di];
      const deckBias = deckBiases[di];
      // Combine deck and student bias
      const effectiveBias =
        studentBiasOffset === "easy" && deckBias === "easy"
          ? "easy"
          : studentBiasOffset === "hard" || deckBias === "hard"
            ? "hard"
            : "moderate";

      // Each student reviews cards ~3-8 times over 30 days
      const reviewsPerCard = 3 + Math.floor(Math.random() * 6);

      for (const card of cards) {
        let prevGrade: number | null = null;

        for (let r = 0; r < reviewsPerCard; r++) {
          const daysAgo = Math.floor(Math.random() * 30);
          const hoursOffset = Math.floor(Math.random() * 12);
          const timestamp = new Date(
            now - daysAgo * 24 * 60 * 60 * 1000 - hoursOffset * 60 * 60 * 1000
          );

          const grade = randomGrade(effectiveBias);
          const responseTimeMs = randomLatency(grade);

          await prisma.reviewEvent.create({
            data: {
              userId: student.id,
              cardId: card.id,
              deckId: deck.id,
              grade,
              responseTimeMs,
              previousGrade: prevGrade,
              sessionId: `session-${student.id}-${daysAgo}`,
              intervalDays: r * 2 + 1,
              easeFactor: 2.5 - r * 0.1,
              streakCount: grade >= 4 ? r : 0,
              createdAt: timestamp,
            },
          });

          prevGrade = grade;
          eventCount++;
        }
      }
    }
  }

  console.log(`✅ Created ${eventCount} review events`);
  console.log("\n🎉 Dashboard seed complete!");
  console.log("\n📌 Login credentials:");
  console.log("   1. Admin:        admin@memorix.app / admin123");
  console.log("   2. Content Lead: contentlead@memorix.app / content123");
  console.log("   3. Creator:      creator@memorix.app / creator123");
  console.log("\n🚀 Start the dashboard:");
  console.log("   1. cd apps/backend && npm run dev");
  console.log("   2. cd apps/dashboard && npm run dev");
  console.log("   3. Open http://localhost:5173");
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
