import type { QueryClient } from "@tanstack/react-query";

import { GLOBAL_API_PREFIXES } from "@hvelv/shared/lib/orgSlugResolution";

import { getQueryClient } from "@/lib/query/client";
import {
  getApiRoomContentUrl,
  getApiRoomQuestionsUrl,
  getApiRoomsUrl,
  getApiTasksUrl,
} from "@/lib/utils/routes/apiRoutes";

/** Keys are flat `[url]` strings; org scope comes from `?slug=` (or `?organizationId=` when no slug is set). */
function orgScoped(key: string, orgSlug?: string): boolean {
  if (!orgSlug) return true;
  const qIndex = key.indexOf("?");
  if (qIndex === -1) return false;
  const params = new URLSearchParams(key.slice(qIndex + 1));
  // No slug identity is also spelled with the organizationId on the key.
  return (
    params.get("slug") === orgSlug || params.get("organizationId") === orgSlug
  );
}

/** Exact resource: same path, any query; sub-resources differ. */
export function matchesResource(
  key: string,
  prefix: string,
  orgSlug?: string,
): boolean {
  if (key === prefix) return orgScoped(key, orgSlug);
  if (!key.startsWith(prefix)) return false;
  if (key[prefix.length] !== "?") return false;
  return orgScoped(key, orgSlug);
}

/** Whether a key addresses the prefix or anything under it. */
function matchesResourceTree(
  key: string,
  prefix: string,
  orgSlug?: string,
): boolean {
  if (!key.startsWith(prefix)) return false;
  if (prefix.endsWith("/")) return orgScoped(key, orgSlug);
  if (key.length === prefix.length) return orgScoped(key, orgSlug);
  const next = key[prefix.length];
  if (next !== "?" && next !== "/") return false;
  return orgScoped(key, orgSlug);
}

function matchesOrgFolderLive(key: string, orgSlug?: string): boolean {
  const liveNodePrefixes = [
    "/api/v1/nodes/count",
    "/api/v1/nodes/breadcrumb",
    "/api/v1/folders/tree",
  ];
  if (
    liveNodePrefixes.some((liveNodePrefix) =>
      matchesResourceTree(key, liveNodePrefix, orgSlug),
    )
  )
    return true;
  if (!key.startsWith("/api/v1/folders/")) return false;
  const rest = key.slice("/api/v1/folders/".length);
  const seg = rest.split(/[/?]/)[0] ?? "";
  // Library folders surface is download-only (`/:id/download`).
  if (!seg) return false;
  return orgScoped(key, orgSlug);
}

function matchesRoomFolderLive(
  key: string,
  foldersBase: string,
  orgSlug?: string,
): boolean {
  const nodesBase = foldersBase.replace(/\/folders$/, "/nodes");
  const liveNodePrefixes = [
    `${nodesBase}/tree`,
    `${nodesBase}/count`,
    `${nodesBase}/breadcrumb`,
  ];
  if (
    liveNodePrefixes.some((liveNodePrefix) =>
      matchesResourceTree(key, liveNodePrefix, orgSlug),
    )
  )
    return true;
  if (!key.startsWith(`${foldersBase}/`)) return false;
  const rest = key.slice(foldersBase.length + 1);
  const seg = rest.split(/[/?]/)[0] ?? "";
  // Skip deleted room folder-read segments; keep `/:id` download + aliases.
  if (
    !seg ||
    seg === "root" ||
    seg === "children" ||
    seg === "all" ||
    seg === "breadcrumb"
  ) {
    return false;
  }
  return orgScoped(key, orgSlug);
}

function matchesCountOnly(
  key: string,
  base: string,
  orgSlug?: string,
): boolean {
  return matchesResourceTree(key, `${base}/count`, orgSlug);
}

export function matchesNodesList(
  key: string,
  contentBase: string,
  orgSlug?: string,
): boolean {
  const prefix = `${contentBase}?`;
  return (
    key.startsWith(prefix) &&
    orgScoped(key, orgSlug) &&
    new URLSearchParams(key.slice(prefix.length)).get("include") === "nodes"
  );
}

function invalidateNodesList(
  contentBase: string,
  orgSlug?: string,
  client: QueryClient = getQueryClient(),
): Promise<void> {
  return client.invalidateQueries({
    predicate: predicateFor((url) =>
      matchesNodesList(url, contentBase, orgSlug),
    ),
  });
}

function urlOf(queryKey: unknown): string | null {
  if (typeof queryKey === "string") return queryKey;
  if (Array.isArray(queryKey) && typeof queryKey[0] === "string") {
    return queryKey[0];
  }
  return null;
}

type ScopedPredicate = (query: { queryKey: unknown }) => boolean;

type PendingInvalidation = {
  predicates: ScopedPredicate[];
  resolvers: Array<{
    resolve: () => void;
    reject: (error: unknown) => void;
  }>;
};

const pendingByClient = new WeakMap<QueryClient, PendingInvalidation>();

/** Coalesce same-tick predicates so bulk mutations scan the cache once. */
function invalidatePredicate(
  client: QueryClient,
  predicate: ScopedPredicate,
): Promise<void> {
  let pending = pendingByClient.get(client);
  if (!pending) {
    pending = { predicates: [], resolvers: [] };
    pendingByClient.set(client, pending);
    const batch = pending;
    queueMicrotask(() => {
      pendingByClient.delete(client);
      const combined: ScopedPredicate = (query) =>
        batch.predicates.some((fn) => fn(query));
      let result: Promise<void>;
      try {
        result = client.invalidateQueries({ predicate: combined });
      } catch (error) {
        for (const { reject } of batch.resolvers) reject(error);
        return;
      }
      void result.then(
        () => {
          for (const { resolve } of batch.resolvers) resolve();
        },
        (error: unknown) => {
          for (const { reject } of batch.resolvers) reject(error);
        },
      );
    });
  }
  pending.predicates.push(predicate);
  return new Promise<void>((resolve, reject) => {
    pending.resolvers.push({ resolve, reject });
  });
}

function predicateFor(
  match: (url: string) => boolean,
): (query: { queryKey: unknown }) => boolean {
  return ({ queryKey }) => {
    const url = urlOf(queryKey);
    return url !== null && match(url);
  };
}

export function invalidateOrgUrls(
  prefixes: string | string[],
  orgSlug: string,
  client: QueryClient = getQueryClient(),
): Promise<void> {
  const list = Array.isArray(prefixes) ? prefixes : [prefixes];
  return invalidatePredicate(
    client,
    predicateFor((url) =>
      list.some((prefix) => matchesResourceTree(url, prefix, orgSlug)),
    ),
  );
}

const GLOBAL_URL_PREFIXES = new Set<string>(GLOBAL_API_PREFIXES);

export function invalidateGlobalUrls(
  prefixes: string | string[],
  client: QueryClient = getQueryClient(),
): Promise<void> {
  const list = Array.isArray(prefixes) ? prefixes : [prefixes];
  for (const prefix of list) {
    if (!GLOBAL_URL_PREFIXES.has(prefix)) {
      throw new Error(`Global invalidation is not allowed for "${prefix}"`);
    }
  }

  return invalidatePredicate(
    client,
    predicateFor((url) =>
      list.some((prefix) => matchesResourceTree(url, prefix)),
    ),
  );
}

/** Overwrite one exact key's cached value without triggering a refetch. */
export function setKeyData<TData = unknown>(
  key: string,
  data: TData | ((current: TData | undefined) => TData | undefined),
  client: QueryClient = getQueryClient(),
): Promise<void> {
  client.setQueryData<TData>([key], data);
  return Promise.resolve();
}

/** Same resolved value into several exact URL keys; updater reads the first key that has data. */
export function setKeysData<TData = unknown>(
  keys: string[],
  data: TData | ((current: TData | undefined) => TData | undefined),
  client: QueryClient = getQueryClient(),
): Promise<void> {
  const unique = [...new Set(keys.filter(Boolean))];
  if (unique.length === 0) return Promise.resolve();

  let next: TData | undefined;
  if (typeof data === "function") {
    let current: TData | undefined;
    for (const key of unique) {
      const existing = client.getQueryData<TData>([key]);
      if (existing !== undefined) {
        current = existing;
        break;
      }
    }
    next = (data as (current: TData | undefined) => TData | undefined)(current);
  } else {
    next = data;
  }

  for (const key of unique) {
    client.setQueryData<TData>([key], next);
  }
  return Promise.resolve();
}

/** Invalidates flat [url] keys by string prefix (TanStack partial matching
 * compares segments by equality, so `/api/documents` would never match
 * `/api/documents?slug=…` keys). `exact: true` pins one full key. */
export function invalidateKey(
  key: string,
  client: QueryClient = getQueryClient(),
  opts?: { exact?: boolean | undefined },
): Promise<void> {
  if (opts?.exact) {
    return client.invalidateQueries({ queryKey: [key], exact: true });
  }
  return client.invalidateQueries({
    predicate: ({ queryKey }) =>
      typeof queryKey[0] === "string" && queryKey[0].startsWith(key),
  });
}

export function invalidateStorageLogs(
  orgSlug?: string,
  client: QueryClient = getQueryClient(),
): Promise<void> {
  return client.invalidateQueries({
    predicate: predicateFor((url) =>
      matchesResourceTree(url, "/api/internal/storage/audit-logs", orgSlug),
    ),
  });
}

/** Org profile keys are slug-scoped; the small org list is invalidated whole. */
export function invalidateOrgProfileQueries(
  orgSlug?: string,
  client: QueryClient = getQueryClient(),
): Promise<void> {
  return Promise.all([
    client.invalidateQueries({
      predicate: predicateFor((url) =>
        matchesResourceTree(url, "/api/organization", orgSlug),
      ),
    }),
    // ORGS_QUERY_KEY — the orgs list never carries a slug.
    client.invalidateQueries({ queryKey: ["/api/organizations"] }),
  ]).then(() => undefined);
}

export async function invalidateOrgContent(
  orgSlug: string,
  client: QueryClient = getQueryClient(),
): Promise<void> {
  await Promise.all([
    invalidateOrgUrls(`/api/v1/content`, orgSlug, client),
    invalidatePredicate(
      client,
      predicateFor((url) => matchesOrgFolderLive(url, orgSlug)),
    ),
    invalidatePredicate(
      client,
      predicateFor((url) =>
        matchesCountOnly(url, `/api/v1/documents`, orgSlug),
      ),
    ),
  ]);
}

export function invalidateOrgLinks(
  orgSlug: string,
  client: QueryClient = getQueryClient(),
): Promise<void> {
  return invalidateOrgUrls("/api/v1/links", orgSlug, client);
}

/** Refresh list, group and permissions: only the list carries derived counts. */
export function invalidateOrgGroups(
  orgSlug: string,
  client: QueryClient = getQueryClient(),
): Promise<void> {
  return invalidateOrgUrls("/api/v1/groups", orgSlug, client);
}

export async function invalidateOrgAgreements(
  orgSlug: string,
  client: QueryClient = getQueryClient(),
): Promise<void> {
  await Promise.all([
    invalidateOrgUrls("/api/v1/agreements", orgSlug, client),
    client.invalidateQueries({ queryKey: ["preset-agreement-issues"] }),
  ]);
}

export async function invalidateOrgRooms(
  orgSlug: string,
  client: QueryClient = getQueryClient(),
): Promise<void> {
  await Promise.all([
    invalidateOrgUrls(getApiRoomsUrl(orgSlug), orgSlug, client),
    client.invalidateQueries({ queryKey: ["qa-attach-options"] }),
  ]);
}

export function invalidateOrgBrandKits(
  orgSlug: string,
  client: QueryClient = getQueryClient(),
): Promise<void> {
  return invalidateOrgUrls("/api/v1/brand-kits", orgSlug, client);
}

export function invalidateOrgNotifications(
  orgSlug: string,
  client: QueryClient = getQueryClient(),
): Promise<void> {
  return invalidateOrgUrls("/api/v1/notifications", orgSlug, client);
}

export async function invalidateRoomTasks(
  orgSlug: string,
  roomId: string,
  client: QueryClient = getQueryClient(),
): Promise<void> {
  await Promise.all([
    invalidateOrgUrls(getApiTasksUrl(orgSlug, roomId), orgSlug, client),
    // Task mutations add audit rows an open activity sidebar reads.
    client.invalidateQueries({ queryKey: ["task-activity"] }),
  ]);
}

export function invalidateRoomQa(
  orgSlug: string,
  roomId: string,
  client: QueryClient = getQueryClient(),
): Promise<void> {
  return invalidateOrgUrls(
    getApiRoomQuestionsUrl(orgSlug, roomId),
    orgSlug,
    client,
  );
}

export async function invalidateMembersInvites(
  orgSlug: string,
  client: QueryClient = getQueryClient(),
): Promise<void> {
  await Promise.all([
    invalidateOrgUrls("/api/v1/members", orgSlug, client),
    invalidateOrgUrls("/api/v1/invitations", orgSlug, client),
  ]);
}

export async function invalidateRoomCaches(
  orgSlug: string,
  roomId: string,
  client: QueryClient = getQueryClient(),
): Promise<void> {
  const foldersBase = `/api/v1/datarooms/${roomId}/folders`;
  const docsBase = `/api/v1/datarooms/${roomId}/documents`;
  await Promise.all([
    invalidateOrgUrls(getApiRoomContentUrl(orgSlug, roomId), orgSlug, client),
    invalidatePredicate(
      client,
      predicateFor((url) => matchesRoomFolderLive(url, foldersBase, orgSlug)),
    ),
    invalidatePredicate(
      client,
      predicateFor((url) => matchesCountOnly(url, docsBase, orgSlug)),
    ),
  ]);
}

export async function invalidateOrgDocs(
  orgSlug: string,
  client: QueryClient = getQueryClient(),
): Promise<void> {
  await Promise.all([
    invalidateOrgUrls(`/api/v1/documents/`, orgSlug, client),
    invalidateNodesList(`/api/v1/content`, orgSlug, client),
  ]);
}

export async function invalidateRoomDocs(
  orgSlug: string,
  roomId: string,
  client: QueryClient = getQueryClient(),
): Promise<void> {
  const docsBase = `/api/v1/datarooms/${roomId}/documents`;
  await Promise.all([
    client.invalidateQueries({
      predicate: predicateFor((url) =>
        matchesCountOnly(url, docsBase, orgSlug),
      ),
    }),
    invalidateNodesList(getApiRoomContentUrl(orgSlug, roomId), orgSlug, client),
    invalidateOrgUrls("/api/v1/documents/", orgSlug, client),
  ]);
}

export async function invalidateOrgFolders(
  orgSlug: string,
  client: QueryClient = getQueryClient(),
): Promise<void> {
  await Promise.all([
    client.invalidateQueries({
      predicate: predicateFor((url) => matchesOrgFolderLive(url, orgSlug)),
    }),
    invalidateNodesList(`/api/v1/content`, orgSlug, client),
  ]);
}

export async function invalidateRoomFolders(
  orgSlug: string,
  roomId: string,
  client: QueryClient = getQueryClient(),
): Promise<void> {
  await Promise.all([
    invalidateRoomTreeLive(orgSlug, roomId, client),
    invalidateNodesList(getApiRoomContentUrl(orgSlug, roomId), orgSlug, client),
  ]);
}

/** Tree/breadcrumb/count only; skips the content list already patched by the caller. */
export async function invalidateRoomTreeLive(
  orgSlug: string,
  roomId: string,
  client: QueryClient = getQueryClient(),
): Promise<void> {
  const foldersBase = `/api/v1/datarooms/${roomId}/folders`;
  await client.invalidateQueries({
    predicate: predicateFor((url) =>
      matchesRoomFolderLive(url, foldersBase, orgSlug),
    ),
  });
}

export function invalidateLinkInvitations(
  orgSlug: string,
  linkId: string,
  client: QueryClient = getQueryClient(),
): Promise<void> {
  return invalidateOrgUrls(
    [
      `/api/v1/links/${linkId}/invitations`,
      `/api/v1/links/${linkId}/invitation-campaigns`,
      `/api/v1/links/${linkId}/detail`,
      `/api/v1/links/${linkId}`,
    ],
    orgSlug,
    client,
  );
}

export type OrgInvalidateScope =
  | "content"
  | "links"
  | "docs"
  | "folders"
  | "rooms"
  | "members"
  | "agreements"
  | "groups"
  | "tags";

export async function invalidateOrgQueries(
  orgSlug: string,
  scopes: OrgInvalidateScope[],
  client: QueryClient = getQueryClient(),
): Promise<void> {
  const tasks: Promise<void>[] = [];
  for (const scope of scopes) {
    switch (scope) {
      case "content":
        tasks.push(invalidateOrgContent(orgSlug, client));
        break;
      case "links":
        tasks.push(invalidateOrgLinks(orgSlug, client));
        break;
      case "docs":
        tasks.push(invalidateOrgDocs(orgSlug, client));
        break;
      case "folders":
        tasks.push(invalidateOrgFolders(orgSlug, client));
        break;
      case "rooms":
        tasks.push(invalidateOrgRooms(orgSlug, client));
        break;
      case "members":
        tasks.push(invalidateMembersInvites(orgSlug, client));
        break;
      case "agreements":
        tasks.push(invalidateOrgAgreements(orgSlug, client));
        break;
      case "groups":
        tasks.push(invalidateOrgGroups(orgSlug, client));
        break;
      case "tags":
        tasks.push(invalidateOrgUrls("/api/v1/tags", orgSlug, client));
        break;
    }
  }
  await Promise.all(tasks);
}
