import { prisma } from "./prisma.js";

export async function ensureDefaultEducatorTrack(): Promise<string> {
  let defaultTrack = await prisma.educatorTrack.findFirst({
    where: { isDefault: true },
    select: { id: true },
  });

  if (!defaultTrack) {
    defaultTrack = await prisma.educatorTrack.findFirst({
      orderBy: { createdAt: "asc" },
      select: { id: true },
    });
  }

  if (!defaultTrack) {
    defaultTrack = await prisma.educatorTrack.create({
      data: {
        name: "General PG",
        brandName: "PG Core",
        stream: "PG",
        ssSubjects: [],
        isDefault: true,
        isActive: true,
      },
      select: { id: true },
    });
  }

  // Ensure any legacy decks or subjects without an educatorTrackId are attached to the default track
  await Promise.all([
    prisma.deck.updateMany({
      where: { educatorTrackId: null },
      data: { educatorTrackId: defaultTrack.id },
    }),
    prisma.subject.updateMany({
      where: { educatorTrackId: null },
      data: { educatorTrackId: defaultTrack.id },
    }),
  ]);

  return defaultTrack.id;
}

export async function getEducatorTrackForUser(userId: string) {
  return prisma.educatorTrack.findFirst({
    where: { userId, isActive: true },
  });
}

export async function resolveEducatorTrackId(
  requestedTrackId: string | undefined,
  userId: string,
  role: string | null,
): Promise<string> {
  const defaultId = await ensureDefaultEducatorTrack();
  if (role === "EDUCATOR") {
    const owned = await getEducatorTrackForUser(userId);
    if (owned) return owned.id;
  }
  if (requestedTrackId && requestedTrackId.trim()) {
    return requestedTrackId.trim();
  }
  return defaultId;
}
