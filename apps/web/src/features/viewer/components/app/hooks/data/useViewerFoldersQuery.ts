"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import {
  createViewerFolder,
  fetchViewerFolders,
  type ViewerFolderRow,
} from "@/features/sharing";
import { ApiRequestError } from "@/lib/api/clientErrors";
import { invalidateKey } from "@/lib/query/invalidation";

function viewerFoldersQueryKey(linkId: string, viewerId: string) {
  return [`fr-viewer-folders:${linkId}:${viewerId}`] as const;
}

export function useViewerFoldersQuery(
  linkId: string | null,
  opts: {
    enabled?: boolean | undefined;
    viewerId?: string | null | undefined;
  } = {},
) {
  const { t } = useLingui();
  const enabled = (opts.enabled ?? true) && Boolean(linkId);
  const viewerId = opts.viewerId?.trim() ?? "";
  return useQuery({
    queryKey: [...viewerFoldersQueryKey(linkId ?? "", viewerId), t],
    queryFn: async ({ signal }): Promise<ViewerFolderRow[]> => {
      const res = await fetchViewerFolders(linkId as string, { signal });
      if (!res.ok) {
        throw new ApiRequestError({
          message: res.forbidden
            ? t`Not authorized to view folders`
            : t`Failed to load folders`,
          status: res.status,
        });
      }
      return res.folders;
    },
    enabled,
    staleTime: 30_000,
    gcTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });
}

export function useCreateViewerFolder(
  linkId: string,
  viewerId?: string | null,
) {
  const { t, i18n } = useLingui();
  const tr = useMemo(() => msgTr(i18n), [i18n]);
  return useMutation({
    mutationKey: ["mutation", "viewer-folders", linkId, "create"] as const,
    // A failed create must reject: resolving with `{ ok: false }` would put
    // the mutation in `success` state and hide the failure from callers.
    mutationFn: async (input: {
      name: string;
      parentId?: string | null | undefined;
    }) => {
      const res = await createViewerFolder(linkId, input, tr);
      if (!res.ok) throw new Error(res.error);
      return res;
    },
    onSuccess: async (res) => {
      await invalidateKey(
        viewerFoldersQueryKey(linkId, viewerId?.trim() ?? "")[0],
      );
      const name = res.folder.name;
      toast.success(t`Folder “${name}” created`);
    },
    onError: (error) => {
      toast.error(
        error instanceof Error && error.message
          ? error.message
          : t`Couldn't create folder. Try again.`,
      );
    },
  });
}
