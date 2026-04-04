-- RedefineTables (add phoneNumber to User with unique constraint)
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "displayName" TEXT,
    "tier" TEXT NOT NULL DEFAULT 'FREE',
    "role" TEXT NOT NULL DEFAULT 'STUDENT',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "preferredLearningTime" TEXT,
    "preferredReviewMode" TEXT,
    "theme" TEXT NOT NULL DEFAULT 'light',
    "streak" INTEGER NOT NULL DEFAULT 0,
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "emailUnsubscribed" BOOLEAN NOT NULL DEFAULT false,
    "unsubscribeToken" TEXT,
    "phoneNumber" TEXT
);
INSERT INTO "new_User" ("createdAt", "displayName", "email", "emailUnsubscribed", "emailVerified", "id", "passwordHash", "preferredLearningTime", "preferredReviewMode", "role", "streak", "theme", "tier", "unsubscribeToken", "updatedAt") SELECT "createdAt", "displayName", "email", "emailUnsubscribed", "emailVerified", "id", "passwordHash", "preferredLearningTime", "preferredReviewMode", "role", "streak", "theme", "tier", "unsubscribeToken", "updatedAt" FROM "User";
DROP TABLE "User";
ALTER TABLE "new_User" RENAME TO "User";
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
CREATE UNIQUE INDEX "User_unsubscribeToken_key" ON "User"("unsubscribeToken");
CREATE UNIQUE INDEX "User_phoneNumber_key" ON "User"("phoneNumber");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateTable
CREATE TABLE "OtpToken" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "otpHash" TEXT NOT NULL,
    "sessionToken" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" DATETIME NOT NULL,
    "used" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "OtpToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "OtpToken_sessionToken_key" ON "OtpToken"("sessionToken");

-- CreateIndex
CREATE INDEX "OtpToken_userId_idx" ON "OtpToken"("userId");

-- CreateIndex
CREATE INDEX "OtpToken_sessionToken_idx" ON "OtpToken"("sessionToken");
