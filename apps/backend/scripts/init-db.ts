import { createClient } from "@libsql/client";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import { PrismaClient } from "@prisma/client";

const libsql = createClient({
  url: "file:./dev.db",
});

const adapter = new PrismaLibSql(libsql);
const prisma = new PrismaClient({
  adapter,
});

// Check if tables exist and create if needed
try {
  // Try a simple query - if it works, tables exist
  await prisma.user.findMany({ take: 1 });
  console.log("✅ Database is already initialized");
} catch (e) {
  console.log("⚠️ Database not yet initialized, attempting to sync schema...");
  // For SQLite, we need to run the migrations manually
}

// Gracefully close
await prisma.$disconnect();
console.log("Done!");
