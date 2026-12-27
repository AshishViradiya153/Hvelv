import type { QueryClient } from "@tanstack/react-query";

import type {
  ContentNodeRow,
  ContentNodesPage,
} from "@/features/content/server/queries/shared/contentNodes";
import { contentNodeOrderKey } from "@/features/datarooms/shared/ordering/contentReorder";
import { defined } from "@/lib/defined";
import { getQueryClient } from "@/lib/query/client";
import { matchesNodesList } from "@/lib/query/invalidation";
import { getApiRoomContentUrl } from "@/lib/utils/routes/apiRoutes";

export type ContentPageSnapshot = {
  queryKey: string;
  previous: ContentNodesPage;
};

export type ContentListSpace = "library" | "personal";

export type ContentListScope = {
  roomId?: string | undefined;
  space?: ContentListSpace | undefined;
};

function isPersonalContentUrl(url: string): boolean {
  const queryIndex = url.indexOf("?");
  if (queryIndex === -1) return false;
  return (
    new URLSearchParams(url.slice(queryIndex + 1)).get("space") === "personal"
  );
}

function contentListPredicate(
  orgSlug: string,
  roomId: string | undefined,
  space: ContentListSpace = "library",
) {
  const contentBase = roomId
    ? getApiRoomContentUrl(orgSlug, roomId)
    : "/api/v1/content";
  return ({ queryKey }: { queryKey: unknown }): boolean => {
    const url =
      Array.isArray(queryKey) && typeof queryKey[0] === "string"
        ? queryKey[0]
        : null;
    if (url === null || !matchesNodesList(url, contentBase, orgSlug)) {
      return false;
    }
    // `/api/v1/content` serves both the library and personal lists; the
    // `space=personal` discriminator keeps a patch from crossing surfaces.
    if (roomId) return true;
    return space === "personal"
      ? isPersonalContentUrl(url)
      : !isPersonalContentUrl(url);
  };
}

function contentListQueries(
  orgSlug: string,
  roomId: string | undefined,
  client: QueryClient,
  space?: ContentListSpace | undefined,
) {
  return client.getQueriesData<ContentNodesPage>({
    predicate: contentListPredicate(orgSlug, roomId, space),
  });
}

// Cancel in-flight list fetches so a late refetch cannot overwrite an
// optimistic patch applied right after (standard onMutate discipline).
export function cancelContentListQueries(
  orgSlug: string,
  scope: ContentListScope,
  client: QueryClient = getQueryClient(),
): Promise<void> {
  return client.cancelQueries({
    predicate: contentListPredicate(orgSlug, scope.roomId, scope.space),
  });
}
export function patchCurrentContentPage(
  orgSlug: string,
  roomId: string,
  previousOrderKey: string,
  nextItems: ContentNodeRow[],
  client: QueryClient = getQueryClient(),
): ContentPageSnapshot[] {
  const snapshots: ContentPageSnapshot[] = [];
  for (const [queryKey, data] of contentListQueries(orgSlug, roomId, client)) {
    if (!data?.items) continue;
    if (contentNodeOrderKey(data.items) !== previousOrderKey) continue;
    const url: unknown = Array.isArray(queryKey) ? queryKey[0] : null;
    if (typeof url !== "string") continue;
    snapshots.push({ queryKey: url, previous: data });
    client.setQueryData<ContentNodesPage>([url], {
      ...data,
      items: nextItems,
    });
  }
  return snapshots;
}
export function patchContentNodeInPages(
  orgSlug: string,
  input: {
    roomId?: string | undefined;
    space?: ContentListSpace | undefined;
    nodeId: string;
    patch: Partial<Pick<ContentNodeRow, "name">>;
  },
  client: QueryClient = getQueryClient(),
): ContentPageSnapshot[] {
  const snapshots: ContentPageSnapshot[] = [];
  for (const [queryKey, data] of contentListQueries(
    orgSlug,
    input.roomId,
    client,
    input.space,
  )) {
    if (!data?.items) continue;
    const index = data.items.findIndex((row) => row.nodeId === input.nodeId);
    if (index < 0) continue;
    const url: unknown = Array.isArray(queryKey) ? queryKey[0] : null;
    if (typeof url !== "string") continue;
    const current = defined(data.items[index]);
    snapshots.push({ queryKey: url, previous: data });
    const items = data.items.slice();
    items[index] = { ...current, ...input.patch };
    client.setQueryData<ContentNodesPage>([url], { ...data, items });
  }
  return snapshots;
}
export function restoreContentPageSnapshots(
  snapshots: ContentPageSnapshot[],
  client: QueryClient = getQueryClient(),
): void {
  for (const { queryKey, previous } of snapshots) {
    client.setQueryData<ContentNodesPage>([queryKey], previous);
  }
}
