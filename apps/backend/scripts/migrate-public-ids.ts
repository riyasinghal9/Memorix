/**
 * Migration Script: Populate publicId for existing records
 * 
 * This script ensures all existing Deck and Card records have a publicId.
 * Run this after applying the schema changes if you have existing data.
 */

import { PrismaClient } from '@prisma/client';
import { createId } from '@paralleldrive/cuid2';

const prisma = new PrismaClient();

async function main() {
  console.log('🚀 Starting publicId migration...\n');

  // Update Decks without publicId
  const decksWithoutPublicId = await prisma.deck.findMany({
    where: {
      publicId: null,
    },
  });

  console.log(`📦 Found ${decksWithoutPublicId.length} decks without publicId`);

  for (const deck of decksWithoutPublicId) {
    const publicId = createId();
    await prisma.deck.update({
      where: { id: deck.id },
      data: { publicId },
    });
    console.log(`  ✅ Updated deck ${deck.id} with publicId: ${publicId}`);
  }

  // Update Cards without publicId
  const cardsWithoutPublicId = await prisma.card.findMany({
    where: {
      publicId: null,
    },
  });

  console.log(`\n🃏 Found ${cardsWithoutPublicId.length} cards without publicId`);

  for (const card of cardsWithoutPublicId) {
    const publicId = createId();
    await prisma.card.update({
      where: { id: card.id },
      data: { publicId },
    });
    console.log(`  ✅ Updated card ${card.id} with publicId: ${publicId}`);
  }

  console.log('\n✨ Migration completed successfully!');
}

main()
  .catch((e) => {
    console.error('❌ Migration failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
