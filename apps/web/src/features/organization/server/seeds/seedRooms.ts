import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import { NextRequest } from "next/server";

import { db } from "@hvelv/db";
import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { contentScopeForRole } from "@/features/auth";
import { getActorRoleForUser, getServerSession } from "@/features/auth/server";
import { featureAllowed } from "@/features/billing/server";
import {
  hasInvalidTagIdParam,
  readSearchParamString,
  readTagIds,
  resolveLinkFacetFilters,
} from "@/features/content";
import {
  getDocument,
  getLinks,
  getRoomQuestions,
  getRooms,
  getViewerGroups,
  loadRoomDocumentsBootstrap,
  type RoomDocumentsCacheSeeds,
} from "@/features/content/server";
import { DEFAULT_TASK_BOX_FILTER } from "@/features/datarooms/lib";
import {
  getAccess as getDataroomAccess,
  getTasksSummary,
  isDocumentActiveInRoom,
  serializeDataroom,
} from "@/features/datarooms/server";
import { canSeedRoomDocumentDetail } from "@/features/organization/server/seeds/roomDocumentGate";
import { seedOrgLayout } from "@/features/organization/server/seeds/seedOrgLayout";
import { isDocumentAccessible } from "@/lib/api/documentOwnership";
import { listEnvelope } from "@/lib/api/listEnvelope";
import { toApiJson as asApiJson } from "@/lib/api/toApiJson";
import type { ContentFilter } from "@/lib/constants";
import { tzFromPrefsServer } from "@/lib/localization/tz";
import {
  dataroomAccessDefaultUrl,
  dataroomGroupsUrl,
  dataroomLinksDefaultUrl,
  dataroomQuestionsDefaultUrl,
  dataroomTasksSummaryUrl,
  documentDetailUrl,
  roomsListUrl,
} from "@/lib/query/keys";
import { serverPrefsFields } from "@/lib/user-preferences/serverUserPreferences";

import {
  loadRoomForRequest,
  requireUuidParam,
  resolveSeedLinkActor,
  seedActorMay,
  seedLinkFacetArgs,
  TAB_ONLY_PARAMS,
} from "./seedsShared";

const seedRoomsListCached = cache(
  async (
    slug: string,
    isArchived: boolean,
  ): Promise<Record<string, unknown> | null> => {
    const layout = await seedOrgLayout(slug);
    if (!layout.hasSession || !layout.organization) return null;

    const session = await getServerSession();
    if (!session?.user.id) return null;

    const roomArgs = {
      organizationId: layout.organization.id,
      userId: session.user.id,
      isArchived,
    };
    // The seed rides every org navigation: past 1000 rooms the RSC payload
    // cost outweighs the saved round-trip — skip seeding, client fetches.
    // One query: the unpaginated result carries its own count.
    const { rooms } = await getRooms(roomArgs);
    if (rooms.length > 1000) return {};

    const organizationId = layout.organization.id;
    const key = orgDataKey(roomsListUrl(isArchived), slug, organizationId);
    if (!key) return null;
    return { [key]: asApiJson(rooms) };
  },
);

export function seedRoomsList(args: {
  slug: string;
  isArchived: boolean;
}): Promise<Record<string, unknown> | null> {
  return seedRoomsListCached(args.slug, args.isArchived);
}

export async function seedRoomShell(args: {
  slug: string;
  dataroomId: string;
}): Promise<Record<string, unknown> | null> {
  const loaded = await loadRoomForRequest({
    slug: args.slug,
    id: args.dataroomId,
  });
  if (!loaded.room) return null;

  const key = orgDataKey(
    `/api/v1/datarooms/${args.dataroomId}/detail`,
    args.slug,
    loaded.organization?.id,
  );
  if (!key) return null;
  return { [key]: asApiJson(serializeDataroom(loaded.room)) };
}

export async function requirePersonalSpaceRoute(slug: string): Promise<void> {
  const layout = await seedOrgLayout(slug);
  if (!layout.organization) return;
  const allowed = await featureAllowed(layout.organization.id, "personalSpace");
  if (!allowed) {
    redirect(`/organization/${slug}`);
  }
}

export async function seedRoomDocumentsPage(args: {
  slug: string;
  dataroomId: string;
  activeFilter: ContentFilter;
  folderId: string | null;
  searchParams?: { [key: string]: string | string[] | undefined } | undefined;
}): Promise<RoomDocumentsCacheSeeds | null> {
  requireUuidParam(args.folderId);
  const loaded = await loadRoomForRequest({
    slug: args.slug,
    id: args.dataroomId,
  });
  if (!loaded.room || !loaded.organization) return null;

  // Malformed tag filter: never seed an unfiltered payload under it;
  // the client fetch 400s with the real error instead.
  if (hasInvalidTagIdParam(args.searchParams ?? {})) return null;
  const tagIds = readTagIds(args.searchParams ?? {});
  const serverPrefs = await serverPrefsFields();
  const timeZone = tzFromPrefsServer({
    timezone: serverPrefs?.timezone ?? null,
  });

  const bootstrap = await loadRoomDocumentsBootstrap({
    organizationSlug: args.slug,
    organizationId: loaded.organization.id,
    dataroomId: args.dataroomId,
    activeFilter: args.activeFilter,
    folderId: args.folderId,
    tagIds,
    ownOnlyUserId: undefined,
    timeZone,
    searchParams: args.searchParams,
  });

  return bootstrap?.fallback ?? null;
}

export async function seedDataroomGroupsPage(args: {
  slug: string;
  dataroomId: string;
}): Promise<Record<string, unknown> | null> {
  const loaded = await loadRoomForRequest({
    slug: args.slug,
    id: args.dataroomId,
  });
  if (!loaded.room || !loaded.organization) return null;

  if (!(await seedActorMay(loaded.organization.id, "admin"))) {
    return {};
  }

  const key = orgDataKey(
    dataroomGroupsUrl(args.dataroomId),
    args.slug,
    loaded.organization.id,
  );
  if (!key) return null;

  const { groups, total } = await getViewerGroups({
    organizationId: loaded.organization.id,
    dataRoomId: args.dataroomId,
  });
  return { [key]: asApiJson(listEnvelope(groups, total)) };
}

export async function seedDataroomQuestionsPage(args: {
  slug: string;
  dataroomId: string;
  searchParams?: { [key: string]: string | string[] | undefined } | undefined;
}): Promise<Record<string, unknown> | null> {
  const loaded = await loadRoomForRequest({
    slug: args.slug,
    id: args.dataroomId,
  });
  if (!loaded.room || !loaded.organization) return null;

  const urlParams = args.searchParams ?? {};
  if (Object.keys(urlParams).length > 0) return {};

  if (!(await seedActorMay(loaded.organization.id, "member"))) {
    return {};
  }

  const key = orgDataKey(
    dataroomQuestionsDefaultUrl(args.dataroomId),
    args.slug,
    loaded.organization.id,
  );
  if (!key) return null;

  const result = await getRoomQuestions({
    dataroomId: args.dataroomId,
    organizationId: loaded.organization.id,
    page: 1,
    perPage: 10,
    sort: [{ id: "createdAt", desc: true }],
  });
  return { [key]: asApiJson(result) };
}

export async function seedDataroomTasksPage(args: {
  slug: string;
  dataroomId: string;
}): Promise<Record<string, unknown> | null> {
  const loaded = await loadRoomForRequest({
    slug: args.slug,
    id: args.dataroomId,
  });
  if (!loaded.room || !loaded.organization) return null;

  if (!(await seedActorMay(loaded.organization.id, "member"))) {
    return {};
  }

  const key = orgDataKey(
    dataroomTasksSummaryUrl(args.dataroomId),
    args.slug,
    loaded.organization.id,
  );
  if (!key) return null;

  const result = await getTasksSummary({
    dataRoomId: args.dataroomId,
    organizationId: loaded.organization.id,
    filter: DEFAULT_TASK_BOX_FILTER,
  });
  return { [key]: asApiJson(result) };
}

export async function seedDataroomAccessPage(args: {
  slug: string;
  dataroomId: string;
  searchParams?: { [key: string]: string | string[] | undefined } | undefined;
}): Promise<Record<string, unknown> | null> {
  const loaded = await loadRoomForRequest({
    slug: args.slug,
    id: args.dataroomId,
  });
  if (!loaded.room || !loaded.organization) return null;

  const urlParams = args.searchParams ?? {};
  const tab = readSearchParamString(urlParams, "tab");
  if (tab !== "members") return {};

  for (const key of Object.keys(urlParams)) {
    if (!TAB_ONLY_PARAMS.has(key)) {
      return {};
    }
  }

  const url = dataroomAccessDefaultUrl(args.dataroomId);
  const key = orgDataKey(url, args.slug, loaded.organization.id);
  if (!key) return null;

  const searchParams = new URLSearchParams(url.split("?")[1] ?? "");
  const perPageParam = searchParams.get("perPage");
  const result = await getDataroomAccess({
    dataroomId: args.dataroomId,
    organizationId: loaded.organization.id,
    page: 1,
    perPage: perPageParam ? Number(perPageParam) : undefined,
    sort: searchParams.get("sort") ?? undefined,
  });
  return { [key]: asApiJson(result) };
}

export async function seedDataroomLinksPage(args: {
  slug: string;
  dataroomId: string;
  searchParams?: { [key: string]: string | string[] | undefined } | undefined;
}): Promise<Record<string, unknown> | null> {
  const loaded = await loadRoomForRequest({
    slug: args.slug,
    id: args.dataroomId,
  });
  if (!loaded.room || !loaded.organization) return null;

  const urlParams = args.searchParams ?? {};
  if (Object.keys(urlParams).length > 0) return {};

  const url = dataroomLinksDefaultUrl(args.dataroomId);
  const key = orgDataKey(url, args.slug, loaded.organization.id);
  if (!key) return null;

  const searchParams = new URLSearchParams(url.split("?")[1] ?? "");
  const facetFilters = resolveLinkFacetFilters(searchParams);
  // Room seeds never apply exclusions: loadRoomForRequest guards membership.
  const actor = await resolveSeedLinkActor(loaded.organization.id, "never");
  if ("failClosed" in actor) return {};
  const result = await getLinks({
    organizationId: loaded.organization.id,
    dataRoomId: args.dataroomId,
    viewerUserId: actor.seedUserId ?? undefined,
    ownOnlyUserId: actor.ownOnlyUserId,
    ...seedLinkFacetArgs(facetFilters, searchParams),
  });
  return { [key]: asApiJson(result) };
}

/** A room-scoped document must still be placed in that room. */
export async function seedRoomDocDetail(args: {
  slug: string;
  dataroomId: string;
  documentId: string;
}): Promise<Record<string, unknown> | null> {
  requireUuidParam(args.documentId);
  const loaded = await loadRoomForRequest({
    slug: args.slug,
    id: args.dataroomId,
  });
  const session = await getServerSession();
  const userId = session?.user.id;
  const [accessible, activeInRoom] =
    loaded.room && loaded.organization && userId
      ? await Promise.all([
          isDocumentAccessible({
            organizationId: loaded.organization.id,
            documentId: args.documentId,
            userId,
            scope: contentScopeForRole(loaded.organization.userRole),
          }),
          isDocumentActiveInRoom({
            documentId: args.documentId,
            dataRoomId: args.dataroomId,
          }),
        ])
      : [false, false];

  if (
    !canSeedRoomDocumentDetail({
      hasRoom: Boolean(loaded.room),
      hasOrganization: Boolean(loaded.organization),
      userId,
      documentAccessible: accessible,
      activeInRoom,
    })
  ) {
    return null;
  }

  const organizationId = loaded.organization?.id;
  if (!organizationId) return null;

  const detail = await getDocument({
    documentId: args.documentId,
    organizationId,
    userId,
    roomActor: userId
      ? {
          userId,
          scope: contentScopeForRole(loaded.organization?.userRole),
        }
      : undefined,
  });
  if (!detail) return null;

  const key = orgDataKey(
    documentDetailUrl(args.documentId),
    args.slug,
    organizationId,
  );
  if (!key) return null;
  return { [key]: asApiJson(detail) };
}

export async function seedGroupDetailPage(args: {
  slug: string;
  groupId: string;
}): Promise<Record<string, unknown> | null> {
  const layout = await seedOrgLayout(args.slug);
  if (!layout.organization) return null;
  const session = await getServerSession();
  if (!session?.user.id) return null;
  if (!(await seedActorMay(layout.organization.id, "admin"))) {
    return {};
  }
  const membership = layout.organizations.find(
    (org) => org.id === layout.organization?.id,
  );
  const actorRole = await getActorRoleForUser(
    db,
    layout.organization.id,
    session.user.id,
  ).catch(() => null);
  if (!membership || !actorRole) return {};
  const { getGroupDetailCore } =
    await import("@/lib/api/handlers/groups/[groupId]/handlers");
  const payload = await getGroupDetailCore(
    new NextRequest("http://seed.local/"),
    {
      organizationId: layout.organization.id,
      actor: {
        organizationId: layout.organization.id,
        userId: session.user.id,
        role: membership.role,
        scope: contentScopeForRole(membership.role),
        transport: "session",
        dataroomIds: null,
        linkIds: null,
      },
    },
    { groupId: args.groupId },
  ).catch(() => null);
  if (!payload) return {};
  const key = orgDataKey(
    `/api/v1/groups/${args.groupId}/detail`,
    args.slug,
    layout.organization.id,
  );
  if (!key) return null;
  return { [key]: asApiJson(payload) };
}
