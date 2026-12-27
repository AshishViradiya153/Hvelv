"use client";

import { useCallback, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { asOrganizationId } from "@hvelv/shared/lib/ids";
import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import {
  DATAROOM_FOLDER_ROOT,
  fileRequestDestFromLink,
  needsFileRequestDataRoom,
  normalizeFolderId,
  toFileRequestDestination,
  type FileRequestDestinationMode,
} from "@/features/sharing";
import {
  listOrgFoldersForCollect,
  listRoomsForCollect,
} from "@/lib/actions/fileRequest";
import { apiQueryOptions } from "@/lib/query/options";
import type { FolderTreeNode } from "@/lib/types/folderTree";

import { useRoomUploadFolder } from "./useRoomFolders";

type CollectRoom = { id: string; name: string };

const EMPTY_COLLECT_ROOMS: CollectRoom[] = [];
const EMPTY_ORG_FOLDERS: FolderTreeNode[] = [];

export interface FileRequestDestOptions {
  enabled: boolean;
  organizationId?: string | undefined;
}

export function useFileRequestDestination({
  enabled,
  organizationId,
}: FileRequestDestOptions) {
  const [mode, setMode] = useState<FileRequestDestinationMode>("all_documents");
  const [orgFolderId, setOrgFolderId] = useState<string | null>(null);
  const [dataRoomId, setDataRoomId] = useState<string | null>(null);
  const {
    folders: dataRoomFolders,
    folderId: dataRoomFolderId,
    setFolderId: setDrFolderId,
    reset: resetRoomFolder,
    hydrate: hydrateRoomFolder,
  } = useRoomUploadFolder({
    enabled,
    organizationId,
    dataRoomId,
  });

  const roomsQuery = useQuery({
    ...apiQueryOptions<CollectRoom[]>(
      orgDataKey("/api/v1/links/collect-rooms", undefined, organizationId),
      "links/collect-rooms",
      async () => {
        const res = await listRoomsForCollect({
          organizationId: asOrganizationId(organizationId ?? ""),
        });
        return res.success ? res.data : [];
      },
    ),
    enabled: enabled && Boolean(organizationId),
  });
  const datarooms = roomsQuery.data ?? EMPTY_COLLECT_ROOMS;
  const orgFoldersQuery = useQuery({
    ...apiQueryOptions<FolderTreeNode[]>(
      orgDataKey(
        "/api/v1/links/collect-org-folders",
        undefined,
        organizationId,
      ),
      "links/collect-org-folders",
      async () => {
        const res = await listOrgFoldersForCollect({
          organizationId: asOrganizationId(organizationId ?? ""),
        });
        return res.success ? res.data : [];
      },
    ),
    enabled: enabled && Boolean(organizationId),
  });
  const orgFolders = orgFoldersQuery.data ?? EMPTY_ORG_FOLDERS;

  const onModeChange = useCallback(
    (next: FileRequestDestinationMode) => {
      setMode(next);
      setOrgFolderId(null);
      setDataRoomId(null);
      resetRoomFolder();
    },
    [resetRoomFolder],
  );

  const onDataRoomChange = useCallback(
    (nextRoomId: string | null) => {
      if (dataRoomId === nextRoomId) return;
      resetRoomFolder();
      setDataRoomId(nextRoomId);
    },
    [dataRoomId, resetRoomFolder],
  );

  const reset = useCallback(() => {
    setMode("all_documents");
    setOrgFolderId(null);
    setDataRoomId(null);
    resetRoomFolder();
  }, [resetRoomFolder]);

  const hydrateFromLink = useCallback(
    (link: {
      dataRoomId?: string | null | undefined;
      fileRequestNodeId?: string | null | undefined;
      fileRequestDataRoomNodeId?: string | null | undefined;
    }) => {
      const hydrated = fileRequestDestFromLink(link);
      setMode(hydrated.mode);
      setOrgFolderId(hydrated.orgFolderId);
      setDataRoomId(hydrated.dataRoomId);
      if (hydrated.dataRoomId && hydrated.dataRoomId === dataRoomId) {
        hydrateRoomFolder(hydrated.dataRoomFolderId);
      } else {
        setDrFolderId(
          normalizeFolderId(hydrated.dataRoomFolderId) ?? DATAROOM_FOLDER_ROOT,
        );
      }
    },
    [dataRoomId, hydrateRoomFolder, setDrFolderId],
  );

  const params = useMemo(
    () =>
      toFileRequestDestination({
        mode,
        orgFolderId,
        dataRoomId,
        dataRoomFolderId,
      }),
    [mode, orgFolderId, dataRoomId, dataRoomFolderId],
  );

  const needsDataRoom = needsFileRequestDataRoom({ mode, dataRoomId });

  return {
    mode,
    orgFolderId,
    orgFolders,
    datarooms,
    dataRoomId,
    dataRoomFolderId,
    dataRoomFolders,
    params,
    needsDataRoom,
    onModeChange,
    onOrgFolderIdChange: setOrgFolderId,
    onDataRoomChange,
    onDrFolderIdChange: setDrFolderId,
    reset,
    hydrateFromLink,
  };
}
