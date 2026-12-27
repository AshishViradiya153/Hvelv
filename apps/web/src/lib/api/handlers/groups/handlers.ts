import "server-only";

import { NextRequest } from "next/server";

import {
  readOptionalPageParams,
  readTagIds,
} from "@/features/content/shared/tables/params/tableParams";
import * as groups from "@/features/sharing/server/groups/groups.service";
import { ApiError } from "@/lib/api/errors";
import { listEnvelope } from "@/lib/api/listEnvelope";
import { assertValidTagIdParams } from "@/lib/api/placementParams";
import { isUuid } from "@/lib/utils/isUuid";

export function toGroupJson(
  group: {
    id: string;
    name: string;
    description: string | null;
    dataroomId?: string | null | undefined;
    dataRoomId?: string | null | undefined;
    organizationId?: string | undefined;
    allowForEveryone: boolean;
    enableAllowList?: boolean | undefined;
    allowList?: string[] | undefined;
    memberCount?: number | undefined;
    linkCount?: number | undefined;
    archivedAt?: Date | string | null | undefined;
    createdAt: Date | string;
    updatedAt: Date | string;
    tagIds?: string[] | undefined;
  },
  organizationId: string,
) {
  const iso = (value: Date | string) =>
    value instanceof Date ? value.toISOString() : value;
  return {
    id: group.id,
    name: group.name,
    description: group.description,
    dataRoomId: group.dataroomId ?? group.dataRoomId ?? null,
    organizationId: group.organizationId ?? organizationId,
    allowForEveryone: group.allowForEveryone,
    enableAllowList: group.enableAllowList ?? false,
    allowList: group.allowList ?? [],
    archivedAt:
      group.archivedAt == null
        ? null
        : group.archivedAt instanceof Date
          ? group.archivedAt.toISOString()
          : group.archivedAt,
    createdAt: iso(group.createdAt),
    updatedAt: iso(group.updatedAt),
    _count: {
      memberships: group.memberCount ?? 0,
      links: group.linkCount ?? 0,
    },
    // Pass through (absent when unknown): clients must server-load rather
    // than treat a missing field as "no tags" and wipe on save.
    tagIds: group.tagIds,
  };
}

export async function listGroupsCore(
  request: NextRequest,
  context: {
    organizationId: string;
    actor: import("@/features/auth/server/api-key/actor").ApiActor;
  },
) {
  const searchParams = request.nextUrl.searchParams;
  const dataRoomId = searchParams.get("dataRoomId") || undefined;
  if (dataRoomId && !isUuid(dataRoomId)) {
    throw new ApiError({
      code: "bad_request",
      message: `Invalid dataRoomId filter: ${String(dataRoomId)}`,
    });
  }
  const isArchived = searchParams.get("isArchived") === "true";
  assertValidTagIdParams(searchParams);
  const tagIds = readTagIds(searchParams);
  const pagination = readOptionalPageParams(searchParams);

  const result = await groups.listGroups(context.actor, {
    dataroomId: dataRoomId,
    tagIds,
    isArchived,
    ...pagination,
  });

  return listEnvelope(
    result.groups.map((group) => toGroupJson(group, context.organizationId)),
    result.total,
    pagination,
  );
}
