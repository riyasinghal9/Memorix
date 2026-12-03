import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

const subjects = [
  // MBBS Year I
  "Anatomy",
  "General Physiology",
  "Biochemistry",

  // MBBS Year II
  "General Pharmacology",
  "General Pathology",
  "Microbiology",
  "Immunology",
  "Forensic Medicine & Toxicology",

  // MBBS Year III
  "Community Medicine",
  "ENT",
  "Ophthalmology",

  // MBBS Year IV
  "General Medicine",
  "General Surgery",
  "Obstetrics & Gynecology",
  "Pediatrics",
  "Orthopedics",
  "Dermatology",
  "Psychiatry",
  "Anaesthesiology",
  "Radiology",

  // Integrated subjects
  "Integrated CVS",
  "Integrated Hematology",
  "Integrated Renal",
  "Integrated Neurology",
  "Integrated Endocrine",
  "Integrated GI-HBP",
  "Integrated Rheumatology",
  "Integrated Respiratory",
];

async function main() {
  // Remove the standalone names so only the general variants remain.
  await prisma.subject.deleteMany({
    where: { name: { in: ["Physiology", "Pharmacology", "Pathology"] } },
  });

  await prisma.subject.updateMany({
    data: { displayOrder: 0 },
  });

  let created = 0;
  let updated = 0;
  for (const [index, name] of subjects.entries()) {
    const existing = await prisma.subject.findUnique({ where: { name } });
    if (!existing) {
      await prisma.subject.create({ data: { name, displayOrder: index } });
      created++;
    } else if (existing.displayOrder !== index) {
      await prisma.subject.update({
        where: { id: existing.id },
        data: { displayOrder: index },
      });
      updated++;
    }
  }

  console.log(`MBBS subjects ready: ${subjects.length} total, ${created} newly added, ${updated} reordered.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => prisma.$disconnect());
