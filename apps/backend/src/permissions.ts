import { prisma } from "./prisma.js";

export type PermissionKey =
  | "canCreateContent"
  | "canCreateCards"
  | "canReview"
  | "canApprove"
  | "canPublish"
  | "canManageTaxonomy"
  | "canManageTeam";

export type UserPermissionsMap = Record<PermissionKey, boolean>;

export function getDefaultPermissionsForRole(role: string | null | undefined): UserPermissionsMap {
  if (role === "ADMIN") {
    return {
      canCreateContent: true,
      canCreateCards: true,
      canReview: true,
      canApprove: true,
      canPublish: true,
      canManageTaxonomy: true,
      canManageTeam: true,
    };
  }
  if (role === "CONTENT_LEAD") {
    return {
      canCreateContent: true,
      canCreateCards: true,
      canReview: true,
      canApprove: true,
      canPublish: false,
      canManageTaxonomy: false,
      canManageTeam: false,
    };
  }
  if (role === "CREATOR") {
    return {
      canCreateContent: true,
      canCreateCards: true,
      canReview: false,
      canApprove: false,
      canPublish: false,
      canManageTaxonomy: false,
      canManageTeam: false,
    };
  }
  if (role === "EDUCATOR") {
    return {
      canCreateContent: false,
      canCreateCards: false,
      canReview: true,
      canApprove: true,
      canPublish: false,
      canManageTaxonomy: false,
      canManageTeam: false,
    };
  }
  return {
    canCreateContent: false,
    canCreateCards: false,
    canReview: false,
    canApprove: false,
    canPublish: false,
    canManageTaxonomy: false,
    canManageTeam: false,
  };
}

export async function getUserPermissions(userId: string): Promise<{ role: string | null; isActive: boolean; permissions: UserPermissionsMap }> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, isActive: true } as any,
  });
  if (!user) {
    return { role: null, isActive: false, permissions: getDefaultPermissionsForRole(null) };
  }
  const role = (user as any).role as string;
  const isActive = (user as any).isActive !== false;
  if (!isActive) {
    return { role, isActive: false, permissions: getDefaultPermissionsForRole(null) };
  }
  if (role === "ADMIN") {
    return { role, isActive: true, permissions: getDefaultPermissionsForRole("ADMIN") };
  }
  const custom = await prisma.contentPermission.findUnique({ where: { userId } });
  const defaults = getDefaultPermissionsForRole(role);
  if (!custom) {
    return { role, isActive: true, permissions: defaults };
  }
  return {
    role,
    isActive: true,
    permissions: {
      canCreateContent: custom.canCreateContent,
      canCreateCards: custom.canCreateCards,
      canReview: custom.canReview,
      canApprove: custom.canApprove,
      canPublish: custom.canPublish,
      canManageTaxonomy: custom.canManageTaxonomy,
      canManageTeam: custom.canManageTeam,
    },
  };
}

export async function hasPermission(userId: string, key: PermissionKey): Promise<boolean> {
  const { isActive, permissions } = await getUserPermissions(userId);
  return isActive && permissions[key] === true;
}
