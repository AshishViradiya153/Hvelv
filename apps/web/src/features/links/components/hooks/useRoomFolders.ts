"use client";

import { useCallback, useEffect, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";

import { asDataroomId, asOrganizationId } from "@hvelv/shared/lib/ids";
import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import {
  coerceRoomFolderSelection,
  DATAROOM_FOLDER_ROOT,
  type FolderLabelRow,
} from "@/features/sharing";
import { listCollectFolders } from "@/lib/actions/fileRequest";
import { apiQueryOptions } from "@/lib/query/options";

// Stable identity while pending/disabled: useRoomUploadFolder syncs against
// this identity during render, so a fresh [] would loop forever.
const EMPTY_FOLDERS: FolderLabelRow[] = [];

interface RoomFoldersOptions {
  enabled: boolean;
  organizationId?: string | undefined;
  dataRoomId?: string | null | undefined;
}

function useRoomFolders({
  enabled,
  organizationId,
  dataRoomId,
}: RoomFoldersOptions) {
  const { t } = useLingui();
  const foldersQuery = useQuery({
    ...apiQueryOptions<FolderLabelRow[]>(
      orgDataKey(
        dataRoomId ? `/links/collect-folders/${dataRoomId}` : null,
        undefined,
        organizationId,
      ),
      "links/collect-folders",
      async () => {
        const res = await listCollectFolders({
          organizationId: asOrganizationId(organizationId ?? ""),
          dataRoomId: asDataroomId(dataRoomId ?? ""),
        });
        if (!res.success) {
          throw new Error(res.error);
        }
        return res.data;
      },
    ),
    enabled: Boolean(enabled && organizationId && dataRoomId),
  });

  useEffect(() => {
    if (foldersQuery.error) {
      toast.error(t`Could not load folders. Reopen this panel to retry.`);
    }
  }, [foldersQuery.error, t]);

  return {
    folders: foldersQuery.data ?? EMPTY_FOLDERS,
    loaded: foldersQuery.isSuccess,
  };
}

interface RoomUploadFolderOptions extends RoomFoldersOptions {
  initialFolderId?: string | undefined;
}

export function useRoomUploadFolder({
  initialFolderId = DATAROOM_FOLDER_ROOT,
  ...folderOptions
}: RoomUploadFolderOptions) {
  const { folders, loaded } = useRoomFolders(folderOptions);
  const [folderId, setFolderId] = useState(() =>
    coerceRoomFolderSelection(initialFolderId, [], false),
  );

  const [prevSync, setPrevSync] = useState({ loaded, folders });
  if (prevSync.loaded !== loaded || prevSync.folders !== folders) {
    setPrevSync({ loaded, folders });
    if (loaded) {
      setFolderId((current) =>
        coerceRoomFolderSelection(current, folders, true),
      );
    }
  }

  const reset = useCallback(() => {
    setFolderId(DATAROOM_FOLDER_ROOT);
  }, []);

  const hydrate = useCallback(
    (raw: string | null | undefined) => {
      setFolderId(coerceRoomFolderSelection(raw, folders, loaded));
    },
    [folders, loaded],
  );

  return { folders, loaded, folderId, setFolderId, reset, hydrate };
}
