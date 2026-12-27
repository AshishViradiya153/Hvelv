import type { MemberRole } from "@hvelv/db/enums";

/** The only three roles in the system. Rank strictly increases. */
export const ROLE_RANK: Record<MemberRole, number> = {
  member: 0,
  admin: 1,
  owner: 2,
};

export type Role = MemberRole;

export function hasAtLeastRole(
  role: MemberRole | null | undefined,
  min: MemberRole,
): boolean {
  return role != null && ROLE_RANK[role] >= ROLE_RANK[min];
}

export function isAdmin(role: MemberRole | null | undefined): boolean {
  return hasAtLeastRole(role, "admin");
}

export function isOwner(role: MemberRole | null | undefined): boolean {
  return role === "owner";
}

/** Effective key role: ADMIN, capped by creator's live role for personal keys. */
export function effectiveKeyRole(
  keyIsOrgOwned: boolean,
  creatorRole: MemberRole | null | undefined,
): MemberRole | null {
  if (keyIsOrgOwned) return "admin";
  return creatorRole == null
    ? null
    : creatorRole === "member"
      ? "member"
      : "admin";
}

/** Admins/owners see org-wide; members see shared content. */
export function contentScopeForRole(
  role: MemberRole | null | undefined,
): "ALL" | "SHARED" {
  return isAdmin(role) ? "ALL" : "SHARED";
}

export type RoleRequirement = {
  /** Minimum role required; defaults to "member" (any org member). */
  minRole?: MemberRole | undefined;
  /** Restrict to the workspace owner. Checked before minRole. */
  ownerOnly?: boolean | undefined;
};

export function roleDenial(
  role: MemberRole | null | undefined,
  requirement: RoleRequirement,
): "owner" | "role" | null {
  if (requirement.ownerOnly && !isOwner(role)) return "owner";
  if (requirement.minRole && !hasAtLeastRole(role, requirement.minRole)) {
    return "role";
  }
  return null;
}
