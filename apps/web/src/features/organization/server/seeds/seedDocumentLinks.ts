import "server-only";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { getLinks } from "@/features/content/server";
import { toApiJson as asApiJson } from "@/lib/api/toApiJson";
import { documentLinksDefaultUrl } from "@/lib/query/keys";

import { resolveSeedLinkActor } from "./seedsShared";

export async function seedDocumentLinks(args: {
  slug: string;
  documentId: string;
  organizationId: string;
}): Promise<Record<string, unknown> | null> {
  const key = orgDataKey(
    documentLinksDefaultUrl(args.documentId),
    args.slug,
    args.organizationId,
  );
  if (!key) return null;
  // and room exclusions (the seed must not leak links REST would hide).
  const actor = await resolveSeedLinkActor(
    args.organizationId,
    "whenRestricted",
  );
  if ("failClosed" in actor) return {};
  const result = await getLinks({
    organizationId: args.organizationId,
    documentId: args.documentId,
    viewerUserId: actor.seedUserId ?? undefined,
    ownOnlyUserId: actor.ownOnlyUserId,
    ...(actor.excludeDataRoomIds
      ? { excludeDataRoomIds: actor.excludeDataRoomIds }
      : {}),
    page: 1,
    perPage: 10,
    isArchived: false,
  });
  return { [key]: asApiJson(result) };
}
