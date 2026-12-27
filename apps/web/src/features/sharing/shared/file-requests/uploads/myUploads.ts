import { msg } from "@lingui/core/macro";
import { z } from "zod";

import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { FOLDER_NAME_MAX } from "@/features/sharing/shared/file-requests/destination/folders/fileName.ts";
import {
  VIEWER_UPLOADS_MAX_PER_PAGE,
  VIEWER_UPLOADS_PER_PAGE,
  type ViewerUploadsSort,
} from "@/features/sharing/shared/file-requests/destination/folders/viewerFolderScope.ts";
import {
  MANAGE_PERMS,
  type ManagePerm,
} from "@/features/sharing/shared/file-requests/permissions/managePerms.ts";
import { readRestErrorBody } from "@/lib/api/clientErrors";

export const MY_UPLOADS_Q_MAX = 120;

function failure(res: Response, body: unknown, fallback: string) {
  const { message, code } = readRestErrorBody(body, res.status, fallback);
  return { ok: false as const, error: message, code };
}

export type MyUploadRow = {
  documentId: string;
  name: string;
  contentType: string | null;
  type: string | null;
  updatedAt: string | null;
  /** null = dest root */
  parentId: string | null;
};

export type ViewerFolderRow = {
  id: string;
  name: string;
  parentId: string | null;
  path: string | null;
  folderCount: number;
  fileCount: number;
  updatedAt: string | null;
  ownedByViewer: boolean;
};

type MyUploadsSort = ViewerUploadsSort;
export type MyUploadsTableQuery = {
  page: number;
  perPage: number;
  q: string;
  sort: MyUploadsSort;
  dir: "asc" | "desc";
};
export type ViewerQuota = {
  files: number;
  bytes: number;
  maxFiles: number;
  maxBytes: number;
};

export type MyUploadsQuery = {
  page?: number | undefined;
  perPage?: number | undefined;
  q?: string | undefined;
  sort?: MyUploadsSort | undefined;
  dir?: "asc" | "desc" | undefined;
  /** Folder id, "root", or omit (all). */
  parentId?: string | undefined;
};

type MyUploadsPayload = {
  uploads: MyUploadRow[];
  folders: ViewerFolderRow[];
  permissions: ManagePerm[];
  total: number;
  page: number;
  perPage: number;
  pageCount: number;
  quota?: ViewerQuota | undefined;
};

export type MyUploads =
  | { ok: true; data: MyUploadsPayload }
  | { ok: false; forbidden: boolean; code?: string | undefined };

const myUploadsPayloadSchema = z.object({
  uploads: z.array(
    z.object({
      documentId: z.string(),
      name: z.string(),
      contentType: z.string().nullable(),
      type: z.string().nullable(),
      updatedAt: z.string().nullable(),
      parentId: z.string().nullable(),
    }),
  ),
  folders: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      parentId: z.string().nullable(),
      path: z.string().nullable(),
      folderCount: z.number(),
      fileCount: z.number(),
      updatedAt: z.string().nullable(),
      ownedByViewer: z.boolean(),
    }),
  ),
  permissions: z.array(z.enum(MANAGE_PERMS)),
  total: z.number(),
  page: z.number(),
  perPage: z.number(),
  pageCount: z.number(),
  quota: z
    .object({
      files: z.number(),
      bytes: z.number(),
      maxFiles: z.number(),
      maxBytes: z.number(),
    })
    .optional(),
});

function toSearchParams(query: MyUploadsQuery): string {
  const params = new URLSearchParams();
  if (query.page && query.page > 1) params.set("page", String(query.page));
  // Omit default perPage to keep URLs short.
  const perPage =
    query.perPage === undefined
      ? undefined
      : Math.min(
          VIEWER_UPLOADS_MAX_PER_PAGE,
          Math.max(1, Math.floor(query.perPage)),
        );
  if (perPage !== undefined && perPage !== VIEWER_UPLOADS_PER_PAGE) {
    params.set("perPage", String(perPage));
  }
  if (query.q?.trim())
    params.set("q", query.q.trim().slice(0, MY_UPLOADS_Q_MAX));
  if (query.sort && query.sort !== "recent") params.set("sort", query.sort);
  if (query.dir) params.set("dir", query.dir);
  if (query.parentId) params.set("parentId", query.parentId);
  const s = params.toString();
  return s ? `?${s}` : "";
}

export async function fetchMyUploads(
  linkId: string,
  query: MyUploadsQuery = {},
  init?: { signal?: AbortSignal | undefined },
): Promise<MyUploads> {
  try {
    const res = await fetch(
      `/api/file-request/${encodeURIComponent(linkId)}/my-uploads${toSearchParams(query)}`,
      {
        credentials: "include",
        ...(init?.signal ? { signal: init.signal } : {}),
      },
    );
    if (res.ok) {
      const rawBody: unknown = await res.json();
      const parsed = myUploadsPayloadSchema.safeParse(rawBody);
      if (!parsed.success) {
        return { ok: false, forbidden: false, code: "invalid_response" };
      }
      return { ok: true, data: parsed.data };
    }
    const body: unknown = await res.json().catch(() => null);
    const { code } = readRestErrorBody(body, res.status);
    const forbidden =
      res.status === 401 ||
      res.status === 403 ||
      code === "preview_forbidden" ||
      code === "unauthorized";
    // Forward server code (gone/rate-limited) for specific toasts.
    return { ok: false, forbidden, code };
  } catch (error) {
    // A superseded/cancelled query must stay cancelled, not surface as a
    // failed refresh: TanStack Query swallows aborts of its own signal.
    if (
      init?.signal?.aborted ||
      (error instanceof Error && error.name === "AbortError")
    ) {
      throw error;
    }
    return { ok: false, forbidden: false };
  }
}

export async function deleteMyUpload(
  linkId: string,
  documentId: string,
  tr: MsgTr,
): Promise<{ ok: boolean; error?: string | undefined }> {
  try {
    const res = await fetch(
      `/api/file-request/${encodeURIComponent(linkId)}/documents/${encodeURIComponent(documentId)}/delete`,
      {
        method: "POST",
        credentials: "include",
      },
    );
    if (!res.ok) {
      const body: unknown = await res.json().catch(() => null);
      return failure(res, body, tr(msg`Failed to delete file`));
    }
    return { ok: true };
  } catch {
    return { ok: false, error: tr(msg`Failed to delete file`) };
  }
}

export async function renameMyUpload(
  linkId: string,
  documentId: string,
  name: string,
  tr: MsgTr,
): Promise<{
  ok: boolean;
  name?: string | undefined;
  renamed?: boolean | undefined;
  code?: string | undefined;
  error?: string | undefined;
}> {
  const trimmed = name.trim();
  if (!trimmed) return { ok: false, error: tr(msg`Name is required`) };
  try {
    const res = await fetch(
      `/api/file-request/${encodeURIComponent(linkId)}/documents/${encodeURIComponent(documentId)}/rename`,
      {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      },
    );
    if (!res.ok) {
      const body: unknown = await res.json().catch(() => null);
      return failure(res, body, tr(msg`Failed to rename file`));
    }
    // renamed=false is a no-op - don't toast "updated".
    const rawBody: unknown = await res.json();
    const record =
      typeof rawBody === "object" && rawBody !== null ? rawBody : undefined;
    const renamedName =
      record !== undefined &&
      "name" in record &&
      typeof record.name === "string"
        ? record.name
        : undefined;
    const renamedFlag =
      record !== undefined &&
      "renamed" in record &&
      typeof record.renamed === "boolean"
        ? record.renamed
        : undefined;
    return { ok: true, name: renamedName, renamed: renamedFlag ?? true };
  } catch {
    return { ok: false, error: tr(msg`Failed to rename file`) };
  }
}

/** Mirrors server ViewerFolderListRow (server-only); keep in sync. */
export async function fetchViewerFolders(
  linkId: string,
  init?: RequestInit,
): Promise<
  | {
      ok: true;
      folders: ViewerFolderRow[];
      viewerFolderUploadEnabled?: boolean | undefined;
      destinationFolderId?: string | null | undefined;
    }
  | { ok: false; forbidden?: boolean | undefined; status: number }
> {
  const res = await fetch(
    `/api/file-request/${encodeURIComponent(linkId)}/folders`,
    { credentials: "include", ...init },
  );
  if (!res.ok) {
    return {
      ok: false,
      forbidden: res.status === 401 || res.status === 403,
      status: res.status,
    };
  }
  const rawBody: unknown = await res.json();
  const body =
    typeof rawBody === "object" && rawBody !== null
      ? (rawBody as {
          folders?: ViewerFolderRow[] | undefined;
          viewerFolderUploadEnabled?: boolean | undefined;
          destinationFolderId?: string | null | undefined;
        })
      : {};
  return {
    ok: true,
    folders: (body.folders ?? []).map((f) => ({
      ...f,
      folderCount: f.folderCount,
      fileCount: f.fileCount,
      ownedByViewer: Boolean(f.ownedByViewer),
    })),
    viewerFolderUploadEnabled: body.viewerFolderUploadEnabled,
    destinationFolderId: body.destinationFolderId ?? null,
  };
}

export async function createViewerFolder(
  linkId: string,
  input: { name: string; parentId?: string | null | undefined },
  tr: MsgTr,
): Promise<
  | { ok: true; folder: ViewerFolderRow }
  | { ok: false; error: string; code?: string | undefined }
> {
  const name = input.name.trim().slice(0, FOLDER_NAME_MAX);
  if (!name) return { ok: false, error: tr(msg`Folder name is required`) };
  try {
    const res = await fetch(
      `/api/file-request/${encodeURIComponent(linkId)}/folders`,
      {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, parentId: input.parentId ?? null }),
      },
    );
    const body: unknown = await res.json().catch(() => null);
    const folder =
      typeof body === "object" && body !== null && "folder" in body
        ? body.folder
        : undefined;
    if (
      !res.ok ||
      typeof folder !== "object" ||
      folder === null ||
      !("id" in folder) ||
      typeof folder.id !== "string"
    ) {
      return failure(res, body, tr(msg`Failed to create folder`));
    }
    return { ok: true, folder: folder as ViewerFolderRow };
  } catch {
    return { ok: false, error: tr(msg`Failed to create folder`) };
  }
}

export async function moveMyUpload(
  linkId: string,
  documentId: string,
  targetParentId: string | null,
  tr: MsgTr,
): Promise<{
  ok: boolean;
  parentId?: string | null | undefined;
  error?: string | undefined;
  code?: string | undefined;
}> {
  try {
    const res = await fetch(
      `/api/file-request/${encodeURIComponent(linkId)}/documents/${encodeURIComponent(documentId)}/move`,
      {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetParentId }),
      },
    );
    const body: unknown = await res.json().catch(() => null);
    if (!res.ok) {
      return failure(res, body, tr(msg`Failed to move file`));
    }
    const parentId =
      typeof body === "object" &&
      body !== null &&
      "parentId" in body &&
      typeof body.parentId === "string"
        ? body.parentId
        : undefined;
    return { ok: true, parentId: parentId ?? targetParentId };
  } catch {
    return { ok: false, error: tr(msg`Failed to move file`) };
  }
}

export async function renameViewerFolder(
  linkId: string,
  folderId: string,
  name: string,
  tr: MsgTr,
): Promise<{
  ok: boolean;
  name?: string | undefined;
  error?: string | undefined;
  code?: string | undefined;
}> {
  const trimmed = name.trim();
  if (!trimmed) return { ok: false, error: tr(msg`Folder name is required`) };
  try {
    const res = await fetch(
      `/api/file-request/${encodeURIComponent(linkId)}/folders/${encodeURIComponent(folderId)}/rename`,
      {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      },
    );
    const body: unknown = await res.json().catch(() => null);
    if (!res.ok) {
      return failure(res, body, tr(msg`Failed to rename folder`));
    }
    const folder =
      typeof body === "object" && body !== null && "folder" in body
        ? body.folder
        : undefined;
    const folderName =
      typeof folder === "object" &&
      folder !== null &&
      "name" in folder &&
      typeof folder.name === "string"
        ? folder.name
        : undefined;
    return { ok: true, name: folderName ?? trimmed };
  } catch {
    return { ok: false, error: tr(msg`Failed to rename folder`) };
  }
}

export async function deleteViewerFolder(
  linkId: string,
  folderId: string,
  tr: MsgTr,
): Promise<{
  ok: boolean;
  error?: string | undefined;
  code?: string | undefined;
}> {
  try {
    const res = await fetch(
      `/api/file-request/${encodeURIComponent(linkId)}/folders/${encodeURIComponent(folderId)}/delete`,
      {
        method: "POST",
        credentials: "include",
      },
    );
    const body: unknown = await res.json().catch(() => null);
    if (!res.ok) {
      return failure(res, body, tr(msg`Failed to delete folder`));
    }
    return { ok: true };
  } catch {
    return { ok: false, error: tr(msg`Failed to delete folder`) };
  }
}
