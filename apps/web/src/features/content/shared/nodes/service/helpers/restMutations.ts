import { msg } from "@lingui/core/macro";

import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import type { ContentMutation } from "@/features/content/shared/folder/mutations.ts";
import { invalidateTreeSessions } from "@/features/content/shared/tree/treeSession.ts";
import { toRequestError } from "@/lib/api/clientErrors";
import { orgFetch } from "@/lib/fetcher";

type Space = "personal" | undefined;

function spaceQuery(space: Space): string {
  return space === "personal" ? "?space=personal" : "";
}

type NodeJson = {
  id: string;
  name: string;
  parent_id: string | null;
  node_type?: string | undefined;
  document_id?: string | null | undefined;
  organization_id?: string | undefined;
  data_room_id?: string | undefined;
};

/** Documents change the content table, not the folder tree. */
async function readNodesResult(
  res: Response,
): Promise<ContentMutation & { data?: NodeJson | undefined }> {
  if (!res.ok) {
    const error = await toRequestError(res);
    return {
      success: false,
      error: error.message,
      code: error.code,
    };
  }
  const rawBody: unknown = await res.json();
  // Unwrap the v1 `{ data }` envelope when present.
  const body: unknown =
    rawBody !== null && typeof rawBody === "object" && "data" in rawBody
      ? rawBody.data
      : rawBody;
  const node = (
    typeof body === "object" && body !== null ? body : {}
  ) as NodeJson;
  // Any placement write changes a parent's rows/counts, including documents.
  invalidateTreeSessions();
  const rawFolderIds = (body as { trashedFolderIds?: unknown })
    .trashedFolderIds;
  const trashedFolderIds = Array.isArray(rawFolderIds)
    ? rawFolderIds.filter((id): id is string => typeof id === "string")
    : undefined;
  return {
    success: true,
    data: node,
    ...(trashedFolderIds ? { folderIds: trashedFolderIds } : {}),
  };
}

function roomNodesBase(dataRoomId: string) {
  return `/api/v1/datarooms/${encodeURIComponent(dataRoomId)}/nodes`;
}

type PlacementInput = {
  name?: string | undefined;
  parentId?: string | null | undefined;
  beforeNodeId?: string | null | undefined;
  afterNodeId?: string | null | undefined;
  intoSectionId?: string | null | undefined;
  nodeType?: "FOLDER" | "SECTION" | undefined;
};

function placementBody(input: PlacementInput) {
  return {
    ...(input.nodeType ? { node_type: input.nodeType } : {}),
    name: input.name,
    parent_id: input.parentId ?? null,
    before_node_id: input.beforeNodeId ?? undefined,
    after_node_id: input.afterNodeId ?? undefined,
    into_section_id: input.intoSectionId ?? undefined,
  };
}

async function postNode(
  path: string,
  input: PlacementInput,
): Promise<ContentMutation & { data?: NodeJson | undefined }> {
  const res = await orgFetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(placementBody(input)),
  });
  return readNodesResult(res);
}

function asCreatedFolder(
  result: ContentMutation & { data?: NodeJson | undefined },
  translate: MsgTr,
): ContentMutation & {
  data?: { id: string; name: string; parentId: string | null } | undefined;
} {
  if (!result.success) {
    return { success: false, error: result.error, code: result.code };
  }
  if (!result.data) {
    return { success: false, error: translate(msg`Empty response`) };
  }
  return {
    success: true,
    data: {
      id: result.data.id,
      name: result.data.name,
      parentId: result.data.parent_id,
    },
  };
}

function asCreatedSection(
  result: ContentMutation & { data?: NodeJson | undefined },
  translate: MsgTr,
): ContentMutation & {
  data?:
    | {
        id: string;
        name: string;
        parentId: string | null;
        nodeType: "SECTION";
      }
    | undefined;
} {
  const folder = asCreatedFolder(result, translate);
  if (!folder.success || !folder.data) {
    return { success: false, error: folder.error, code: folder.code };
  }
  return {
    success: true,
    data: { ...folder.data, nodeType: "SECTION" },
  };
}

/** POST room SECTION (auto-rename on clash). Sections are dataroom-only. */
export async function createRoomSectionNode(
  input: {
    dataRoomId: string;
    name?: string | undefined;
    parentId?: string | null | undefined;
    beforeNodeId?: string | null | undefined;
    afterNodeId?: string | null | undefined;
  },
  translate: MsgTr,
) {
  return asCreatedSection(
    await postNode(roomNodesBase(input.dataRoomId), {
      ...input,
      nodeType: "SECTION",
    }),
    translate,
  );
}

export async function patchLibraryNode(input: {
  nodeId: string;
  name?: string | undefined;
  parentId?: string | null | undefined;
  space?: Space | undefined;
  toSpace?: "library" | "personal" | undefined;
}): Promise<ContentMutation & { data?: NodeJson | undefined }> {
  const body: Record<string, unknown> = {};
  if (input.name !== undefined) body["name"] = input.name;
  if (input.parentId !== undefined) body["parent_id"] = input.parentId;
  if (input.toSpace !== undefined) body["toSpace"] = input.toSpace;
  const res = await orgFetch(
    `/api/v1/nodes/${encodeURIComponent(input.nodeId)}${spaceQuery(input.space)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
  return readNodesResult(res);
}

export async function patchRoomNode(input: {
  dataRoomId: string;
  nodeId: string;
  name?: string | undefined;
  parentId?: string | null | undefined;
}): Promise<ContentMutation & { data?: NodeJson | undefined }> {
  const body: Record<string, unknown> = {};
  if (input.name !== undefined) body["name"] = input.name;
  if (input.parentId !== undefined) body["parent_id"] = input.parentId;
  const res = await orgFetch(
    `${roomNodesBase(input.dataRoomId)}/${encodeURIComponent(input.nodeId)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
  return readNodesResult(res);
}

/** Trash cascades: LIBRARY folder tree or document placement. */
export async function trashLibraryNode(input: {
  nodeId: string;
  space?: Space | undefined;
}): Promise<ContentMutation> {
  const res = await orgFetch(
    `/api/v1/nodes/${encodeURIComponent(input.nodeId)}${spaceQuery(input.space)}`,
    { method: "DELETE" },
  );
  return readNodesResult(res);
}

/** Trash cascades to the room node tree. */
export async function trashRoomNode(input: {
  dataRoomId: string;
  nodeId: string;
}): Promise<ContentMutation> {
  const res = await orgFetch(
    `${roomNodesBase(input.dataRoomId)}/${encodeURIComponent(input.nodeId)}`,
    { method: "DELETE" },
  );
  return readNodesResult(res);
}

export async function restoreLibraryNode(input: {
  nodeId: string;
  space?: Space | undefined;
}): Promise<ContentMutation & { data?: NodeJson | undefined }> {
  const res = await orgFetch(
    `/api/v1/nodes/${encodeURIComponent(input.nodeId)}/restore${spaceQuery(input.space)}`,
    { method: "POST" },
  );
  return readNodesResult(res);
}

export async function restoreRoomNode(input: {
  dataRoomId: string;
  nodeId: string;
}): Promise<ContentMutation & { data?: NodeJson | undefined }> {
  const res = await orgFetch(
    `${roomNodesBase(input.dataRoomId)}/${encodeURIComponent(input.nodeId)}/restore`,
    { method: "POST" },
  );
  return readNodesResult(res);
}

/** Only trashed nodes, except SECTIONs may be destroyed while active. */
export async function destroyLibraryNode(input: {
  nodeId: string;
  space?: Space | undefined;
}): Promise<ContentMutation> {
  const res = await orgFetch(
    `/api/internal/folders/${encodeURIComponent(input.nodeId)}/destroy${spaceQuery(input.space)}`,
    { method: "POST" },
  );
  return readNodesResult(res);
}

export async function destroyRoomNode(input: {
  dataRoomId: string;
  nodeId: string;
}): Promise<ContentMutation> {
  const res = await orgFetch(
    `/api/internal/datarooms/${encodeURIComponent(input.dataRoomId)}/nodes/${encodeURIComponent(input.nodeId)}/destroy`,
    { method: "POST" },
  );
  return readNodesResult(res);
}

/** Relative sibling reorder (`activeNodeId` over `overNodeId`). */
export async function rebalanceRoomNodes(input: {
  dataRoomId: string;
  parentFolderId: string | null;
  activeNodeId: string;
  overNodeId: string;
}): Promise<ContentMutation> {
  const res = await orgFetch(`${roomNodesBase(input.dataRoomId)}/rebalance`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      parentFolderId: input.parentFolderId,
      activeNodeId: input.activeNodeId,
      overNodeId: input.overNodeId,
    }),
  });
  const result = await readNodesResult(res);
  if (result.success) {
    // A reorder moves rows in the tree.
    invalidateTreeSessions();
  }
  return result;
}

/** Applies a per-node mutation to a batch in bounded-parallel chunks. */
export async function mutateNodesSequential(
  nodeIds: string[],
  op: (nodeId: string) => Promise<ContentMutation>,
  translate: MsgTr,
  opts?: {
    concurrency?: number | undefined;
    /** A not_found here means the goal state already holds (an ancestor
     *  flipped first); count it completed instead of failed. */
    notFoundAsDone?: boolean | undefined;
  },
): Promise<SequentialResult> {
  if (nodeIds.length === 0) {
    return {
      success: true,
      folderIds: [],
      completedNodeIds: [],
      failedNodeIds: [],
    };
  }

  const completedNodeIds: string[] = [];
  const trashedFolderIds: string[] = [];
  const failedNodeIds: string[] = [];
  let firstError: string | undefined;
  let firstCode: string | undefined;

  const CONCURRENCY = opts?.concurrency ?? 8;
  for (let i = 0; i < nodeIds.length; i += CONCURRENCY) {
    const chunk = nodeIds.slice(i, i + CONCURRENCY);
    const results = await Promise.all(
      chunk.map(async (nodeId) => {
        try {
          return {
            nodeId,
            result: await op(nodeId),
            error: undefined as unknown,
          };
        } catch (error) {
          return { nodeId, result: null, error };
        }
      }),
    );
    for (const { nodeId, result, error } of results) {
      if (result === null) {
        failedNodeIds.push(nodeId);
        firstError ??= error instanceof Error ? error.message : undefined;
        continue;
      }
      if (result.success) {
        completedNodeIds.push(nodeId);
        if (result.folderIds) trashedFolderIds.push(...result.folderIds);
      } else if (opts?.notFoundAsDone === true && result.code === "not_found") {
        completedNodeIds.push(nodeId);
      } else {
        failedNodeIds.push(nodeId);
        firstError ??= result.error;
        firstCode ??= result.code;
      }
    }
  }

  const success = failedNodeIds.length === 0;
  const failedCount = failedNodeIds.length;
  const totalCount = nodeIds.length;
  return {
    success,
    folderIds: [...new Set([...completedNodeIds, ...trashedFolderIds])],
    completedNodeIds,
    failedNodeIds,
    ...(success
      ? {}
      : {
          error:
            completedNodeIds.length === 0
              ? (firstError ?? translate(msg`Failed to update items`))
              : `${translate(
                  msg`${failedCount} of ${totalCount} items failed`,
                  { failedCount, totalCount },
                )}. ${firstError ?? ""}`.trim(),
          code: firstCode,
        }),
  };
}

type SequentialResult = ContentMutation & {
  folderIds?: string[] | undefined;
  completedNodeIds?: string[] | undefined;
  failedNodeIds?: string[] | undefined;
};

/** Moves nodes to the root of the other space (library <-> personal).
 * Sequential, folders first: flipping a folder flips its subtree, so a
 * selected descendant then reports not_found — already moved, not failed. */
export function moveNodesAcrossSpaces(
  nodeIds: string[],
  fromSpace: "library" | "personal",
  translate: MsgTr,
): Promise<SequentialResult> {
  return mutateNodesSequential(
    nodeIds,
    (nodeId) =>
      patchLibraryNode({
        nodeId,
        space: fromSpace === "personal" ? "personal" : undefined,
        toSpace: fromSpace === "personal" ? "library" : "personal",
        parentId: null,
      }),
    translate,
    { concurrency: 1, notFoundAsDone: true },
  );
}
