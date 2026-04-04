import { execSync } from "child_process";
import { existsSync } from "fs";
import { join } from "path";

const dbPath = join(process.cwd(), "dev.db");

// Check if database exists and has tables
if (existsSync(dbPath)) {
  try {
    // Try to query - if it works, we're good
    const { execSync } = require("child_process");
    execSync(`sqlite3 ${dbPath} ".tables"`, { stdio: "pipe" });
    console.log("✅ Database already initialized");
    process.exit(0);
  } catch (e) {
    // Tables don't exist, proceed with init
  }
}

// Run the SQL from migration files
const migrationDir = join(process.cwd(), "prisma", "migrations");
const migrations = [
  "20251229173315_init/migration.sql",
  "20260111072514_add_rp_ff_erp_fields/migration.sql",
  "20260111074239_fix_schema_validation_errors/migration.sql",
];

for (const migration of migrations) {
  const sqlPath = join(migrationDir, migration);
  if (existsSync(sqlPath)) {
    try {
      execSync(`sqlite3 ${dbPath} < ${sqlPath}`, { stdio: "inherit" });
      console.log(`✅ Applied: ${migration}`);
    } catch (e) {
      console.error(`❌ Failed to apply ${migration}`);
      process.exit(1);
    }
  }
}

console.log("✅ Database initialized successfully!");
