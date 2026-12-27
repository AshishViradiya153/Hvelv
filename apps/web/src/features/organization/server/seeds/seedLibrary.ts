import "server-only";

import { db } from "@hvelv/db";
import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { contentScopeForRole } from "@/features/auth";
import { getActorRoleForUser, getServerSession } from "@/features/auth/server";
import {
  hasInvalidTagIdParam,
  parseListParams,
  readSearchParamString,
  readTagIds,
  resolveLinkFacetFilters,
} from "@/features/content";
import {
  buildTagsEtag,
  getAgreements,
  getDocument,
  getLinkPage,
  getLinks,
  getTags,
  getTagsVersion,
  getViewers,
  loadOrgDocumentsBootstrap,
  type OrgDocumentsCacheSeeds,
} from "@/features/content/server";
import { notificationFilterSchema } from "@/features/notifications";
import { FEED_LIMIT } from "@/features/notifications/limits";
import {
  countUnread,
  countUnseen,
  getPreferencesPayload,
  listNotifications,
} from "@/features/notifications/server";
import { getOrgMembers } from "@/features/organization/server/queries/getOrgMembers";
import { seedDocumentLinks } from "@/features/organization/server/seeds/seedDocumentLinks.ts";
import { seedOrgLayout } from "@/features/organization/server/seeds/seedOrgLayout";
import { isDocumentAccessible } from "@/lib/api/documentOwnership";
import { roomVisibleToActor } from "@/lib/api/roomExclusion";
import { toApiJson as asApiJson } from "@/lib/api/toApiJson";
import type { ContentFilter } from "@/lib/constants";
import { tzFromPrefsServer } from "@/lib/localization/tz";
import {
  agreementsDefaultUrl,
  contactsDefaultUrl,
  documentDetailUrl,
  fileRequestsDefaultUrl,
  linkDetailUrl,
  membersDefaultUrl,
  notificationsDefaultUrl,
  notificationsPreferencesUrl,
  notificationsUnreadUrl,
  tagsDefaultUrl,
} from "@/lib/query/keys";
import { serverPrefsFields } from "@/lib/user-preferences/serverUserPreferences";

import {
  requireUuidParam,
  resolveSeedLinkActor,
  seedLinkFacetArgs,
  TAB_ONLY_PARAMS,
} from "./seedsShared";
import { CONTACTS_SEED_ACTIVE_TABS, NOTIF_SEED_SAFE_PARAMS } from "./shared";

export async function seedOrgDocumentsPage(args: {
  slug: string;
  activeFilter: ContentFilter;
  space?: "library" | "personal" | undefined;
  folderId: string | null;
  searchParams?: { [key: string]: string | string[] | undefined } | undefined;
}): Promise<OrgDocumentsCacheSeeds | null> {
  requireUuidParam(args.folderId);
  const layout = await seedOrgLayout(args.slug);
  if (!layout.organization) return null;

  const session = await getServerSession();
  if (args.space === "personal" && !session?.user.id) return null;

  const folderId = args.folderId;
  // Malformed tag filter: never seed an unfiltered payload under it;
  // the client fetch 400s with the real error instead.
  if (hasInvalidTagIdParam(args.searchParams ?? {})) return null;
  const tagIds = readTagIds(args.searchParams ?? {});
  const serverPrefs = await serverPrefsFields();
  const timeZone = tzFromPrefsServer({
    timezone: serverPrefs?.timezone ?? null,
  });

  const visibilityScope = contentScopeForRole(layout.organization.userRole);
  const roomActor = session?.user.id
    ? { userId: session.user.id, visibilityScope }
    : undefined;
  const filterRoomId = parseListParams(
    args.searchParams ?? {},
  ).documentsDataRoom;
  // Never seed a room-filtered page the actor cannot see: the cached payload
  // would flash another room's rows before the API 404s.
  if (
    filterRoomId &&
    roomActor &&
    !(await roomVisibleToActor(filterRoomId, roomActor))
  ) {
    return null;
  }

  const bootstrap = await loadOrgDocumentsBootstrap({
    organizationId: layout.organization.id,
    organizationSlug: args.slug,
    activeFilter: args.activeFilter,
    space: args.space,
    ownerId: session?.user.id,
    ownOnlyUserId: undefined,
    roomActor,
    folderId,
    tagIds,
    timeZone,
    searchParams: args.searchParams,
  });

  return bootstrap?.fallback ?? null;
}

export async function seedContactsPage(args: {
  slug: string;
  searchParams?: { [key: string]: string | string[] | undefined } | undefined;
}): Promise<Record<string, unknown> | null> {
  const layout = await seedOrgLayout(args.slug);
  if (!layout.organization) return null;
  const session = await getServerSession();
  if (!session?.user.id) return null;

  const urlParams = args.searchParams ?? {};
  for (const key of Object.keys(urlParams)) {
    const value = urlParams[key];
    if (
      !TAB_ONLY_PARAMS.has(key) ||
      (value !== undefined &&
        !(typeof value === "string" && CONTACTS_SEED_ACTIVE_TABS.has(value)))
    ) {
      return {};
    }
  }

  const key = orgDataKey(
    contactsDefaultUrl(),
    args.slug,
    layout.organization.id,
  );
  if (!key) return null;

  const seedActorRole = await getActorRoleForUser(
    db,
    layout.organization.id,
    session.user.id,
  ).catch(() => null);

  const result = await getViewers({
    organizationId: layout.organization.id,
    callerUserId: session.user.id,
    callerScope: contentScopeForRole(seedActorRole),
    isArchived: false,
    page: 1,
    perPage: 10,
  });
  return { [key]: asApiJson(result) };
}

export async function seedAgreementsPage(args: {
  slug: string;
  searchParams?: { [key: string]: string | string[] | undefined } | undefined;
}): Promise<Record<string, unknown> | null> {
  const layout = await seedOrgLayout(args.slug);
  if (!layout.organization) return null;

  const urlParams = args.searchParams ?? {};
  for (const key of Object.keys(urlParams)) {
    const value = urlParams[key];
    if (key !== "tab" || (value !== undefined && value !== "active")) {
      return {};
    }
  }

  const key = orgDataKey(
    agreementsDefaultUrl(),
    args.slug,
    layout.organization.id,
  );
  if (!key) return null;

  const session = await getServerSession();
  const seedUserId = session?.user.id ?? null;
  const seedActorRole = seedUserId
    ? await getActorRoleForUser(db, layout.organization.id, seedUserId).catch(
        () => null,
      )
    : null;
  // Fail closed when the actor role could not be resolved.
  if (seedUserId && !seedActorRole) return {};
  const result = await getAgreements({
    organizationId: layout.organization.id,
    isArchived: false,
    page: 1,
    perPage: 10,
    ownOnlyUserId: undefined,
    callerUserId: seedUserId ?? undefined,
    callerScope: seedActorRole ? contentScopeForRole(seedActorRole) : undefined,
  });
  return { [key]: asApiJson(result) };
}

export async function seedNotificationsPage(args: {
  slug: string;
  searchParams?: { [key: string]: string | string[] | undefined } | undefined;
}): Promise<Record<string, unknown> | null> {
  const layout = await seedOrgLayout(args.slug);
  if (!layout.organization) return null;

  const session = await getServerSession();
  if (!session?.user.id) return null;

  const urlParams = args.searchParams ?? {};
  for (const key of Object.keys(urlParams)) {
    if (!NOTIF_SEED_SAFE_PARAMS.has(key)) return {};
  }
  const view = readSearchParamString(urlParams, "view") ?? "notifications";
  const filter = readSearchParamString(urlParams, "filter") ?? "all";
  // nuqs array params may arrive repeated or comma-joined; accept both.
  const rawCategory = urlParams["category"];
  const categoryList = (
    Array.isArray(rawCategory) ? rawCategory : (rawCategory ?? "").split(",")
  )
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
  if (view !== "notifications" && view !== "preferences") return {};
  if (filter !== "all" && filter !== "unread") return {};
  if (
    !categoryList.every(
      (item) => notificationFilterSchema.safeParse(item).success,
    )
  ) {
    return {};
  }

  const organizationId = layout.organization.id;
  const userId = session.user.id;
  const seeds: Record<string, unknown> = {};

  const unreadKey = orgDataKey(
    notificationsUnreadUrl(),
    args.slug,
    organizationId,
  );
  const prefsKey =
    view === "preferences"
      ? orgDataKey(notificationsPreferencesUrl(), args.slug, organizationId)
      : null;
  const feedKey =
    view === "notifications" && filter === "all" && categoryList.length === 0
      ? orgDataKey(notificationsDefaultUrl(), args.slug, organizationId)
      : null;

  const unread = countUnread(db, organizationId, userId);
  const unseen = countUnseen(db, organizationId, userId);

  if (prefsKey) {
    const [unreadCount, unseenCount, preferences] = await Promise.all([
      unread,
      unseen,
      getPreferencesPayload(db, organizationId, userId),
    ]);
    if (unreadKey)
      seeds[unreadKey] = asApiJson({
        unread: unreadCount,
        unseen: unseenCount,
      });
    seeds[prefsKey] = asApiJson(preferences);
    return seeds;
  }

  if (feedKey) {
    const [unreadCount, unseenCount, feed] = await Promise.all([
      unread,
      unseen,
      listNotifications(db, {
        organizationId,
        userId,
        limit: FEED_LIMIT,
      }),
    ]);
    if (unreadKey)
      seeds[unreadKey] = asApiJson({
        unread: unreadCount,
        unseen: unseenCount,
      });
    // useFeed reads InfiniteData; a bare page would crash its pages.map.
    seeds[feedKey] = asApiJson({ pages: [feed], pageParams: [null] });
    return seeds;
  }

  if (unreadKey) {
    seeds[unreadKey] = asApiJson({
      unread: await unread,
      unseen: await unseen,
    });
  }
  return seeds;
}

export async function seedFileRequestsPage(args: {
  slug: string;
  searchParams?: { [key: string]: string | string[] | undefined } | undefined;
}): Promise<Record<string, unknown> | null> {
  const layout = await seedOrgLayout(args.slug);
  if (!layout.organization) return null;

  const urlParams = args.searchParams ?? {};
  if (Object.keys(urlParams).length > 0) return {};

  const url = fileRequestsDefaultUrl();

  const key = orgDataKey(url, args.slug, layout.organization.id);
  if (!key) return null;

  // Same parse path as `/api/v1/links`; relative URL needs split.
  const searchParams = new URLSearchParams(url.split("?")[1] ?? "");
  const facetFilters = resolveLinkFacetFilters(searchParams);
  const actor = await resolveSeedLinkActor(layout.organization.id, "always");
  if ("failClosed" in actor) return {};
  const result = await getLinks({
    organizationId: layout.organization.id,
    viewerUserId: actor.seedUserId ?? undefined,
    ownOnlyUserId: actor.ownOnlyUserId,
    ...(actor.excludeDataRoomIds
      ? { excludeDataRoomIds: actor.excludeDataRoomIds }
      : {}),
    ...seedLinkFacetArgs(facetFilters, searchParams),
  });
  return { [key]: asApiJson(result) };
}

export async function seedTagsPage(args: {
  slug: string;
}): Promise<Record<string, unknown> | null> {
  const layout = await seedOrgLayout(args.slug);
  if (!layout.organization) return null;

  const key = orgDataKey(tagsDefaultUrl(), args.slug, layout.organization.id);
  if (!key) return null;

  // Version-before/after snapshot (listTags parity): refetch if a mutation
  // lands between the reads so ETag/total match the rows.
  let version = await getTagsVersion(layout.organization.id);
  let tags = await getTags({ organizationId: layout.organization.id });
  let freshVersion = await getTagsVersion(layout.organization.id);
  for (
    let attempt = 0;
    buildTagsEtag(freshVersion) !== buildTagsEtag(version) && attempt < 3;
    attempt++
  ) {
    version = freshVersion;
    tags = await getTags({ organizationId: layout.organization.id });
    freshVersion = await getTagsVersion(layout.organization.id);
  }
  version = freshVersion;

  return {
    [key]: asApiJson({
      tags,
      total: version.count,
      etag: buildTagsEtag(version),
    }),
  };
}

export async function seedMembersPage(args: {
  slug: string;
  searchParams?: { [key: string]: string | string[] | undefined } | undefined;
}): Promise<Record<string, unknown> | null> {
  const layout = await seedOrgLayout(args.slug);
  if (!layout.organization) return null;

  const urlParams = args.searchParams ?? {};
  for (const key of Object.keys(urlParams)) {
    const value = urlParams[key];
    if (!TAB_ONLY_PARAMS.has(key)) {
      return {};
    }
    if (key === "tab" && value !== undefined && value !== "members") {
      return {};
    }
  }

  const url = membersDefaultUrl();
  const key = orgDataKey(url, args.slug, layout.organization.id);
  if (!key) return null;

  const sort = new URLSearchParams(url.split("?")[1] ?? "").get("sort");
  const result = await getOrgMembers({
    organizationId: layout.organization.id,
    page: 1,
    perPage: 10,
    sort: sort ?? undefined,
  });
  return { [key]: asApiJson(result) };
}

export async function seedDocumentDetailPage(args: {
  slug: string;
  documentId: string;
  searchParams?: { [key: string]: string | string[] | undefined } | undefined;
}): Promise<Record<string, unknown> | null> {
  requireUuidParam(args.documentId);
  const layout = await seedOrgLayout(args.slug);
  if (!layout.hasSession || !layout.organization) return null;

  const session = await getServerSession();
  if (!session?.user.id) return null;

  const accessible = await isDocumentAccessible({
    organizationId: layout.organization.id,
    documentId: args.documentId,
    userId: session.user.id,
    scope: contentScopeForRole(layout.organization.userRole),
  });
  if (!accessible) return null;

  const seedLinks = Object.keys(args.searchParams ?? {}).length === 0;
  const [detail, links] = await Promise.all([
    getDocument({
      documentId: args.documentId,
      organizationId: layout.organization.id,
      userId: session.user.id,
      roomActor: {
        userId: session.user.id,
        scope: contentScopeForRole(layout.organization.userRole),
      },
    }),
    seedLinks
      ? seedDocumentLinks({
          slug: args.slug,
          documentId: args.documentId,
          organizationId: layout.organization.id,
        })
      : Promise.resolve(null),
  ]);
  if (!detail) return null;

  const key = orgDataKey(
    documentDetailUrl(args.documentId),
    args.slug,
    layout.organization.id,
  );
  if (!key) return null;
  const seeds: Record<string, unknown> = { [key]: asApiJson(detail) };
  if (links) Object.assign(seeds, links);
  return seeds;
}

export async function seedLinkDetailPage(args: {
  slug: string;
  linkId: string;
}): Promise<Record<string, unknown> | null> {
  requireUuidParam(args.linkId);
  const layout = await seedOrgLayout(args.slug);
  if (!layout.hasSession || !layout.organization) return null;

  const session = await getServerSession();
  if (!session?.user.id) return null;

  const link = await getLinkPage({
    linkId: args.linkId,
    organizationId: layout.organization.id,
    viewer: {
      userId: session.user.id,
      scope: contentScopeForRole(layout.organization.userRole),
    },
  });
  if (!link) return null;

  const key = orgDataKey(
    linkDetailUrl(args.linkId),
    args.slug,
    layout.organization.id,
  );
  if (!key) return null;
  return { [key]: asApiJson(link) };
}
