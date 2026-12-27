import "server-only";

import { updateGroupPermissionsBodySchema } from "@hvelv/shared/api/schemas/groups";

import type {
  Group,
  GroupMember,
} from "@/features/sharing/server/groups/groups.service";

export { updateGroupPermissionsBodySchema };

export function toGroup(group: Group) {
  return {
    id: group.id,
    name: group.name,
    description: group.description,
    dataroomId: group.dataroomId,
    allowForEveryone: group.allowForEveryone,
    archivedAt: group.archivedAt?.toISOString() ?? null,
    memberCount: group.memberCount,
    linkCount: group.linkCount,
    createdAt: group.createdAt.toISOString(),
    updatedAt: group.updatedAt.toISOString(),
  };
}

export function toGroupMember(member: GroupMember) {
  return {
    id: member.id,
    email: member.email,
    verified: member.verified,
    createdAt: member.createdAt.toISOString(),
    addedAt: member.addedAt.toISOString(),
  };
}
