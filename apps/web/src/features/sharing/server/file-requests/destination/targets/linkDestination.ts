import "server-only";

import { destFolderIdFromLink } from "@/features/sharing/shared/file-requests/destination/targets/fileRequestDestination.ts";

export type CollectLinkDestination = {
  id: string;
  dataRoomId: string | null;
  destinationFolderId: string | null;
  viewerFolderUploadEnabled: boolean;
};

export function collectDestFromLink(link: {
  id: string;
  dataRoomId?: string | null | undefined;
  fileRequestNodeId?: string | null | undefined;
  fileRequestDataRoomNodeId?: string | null | undefined;
  viewerFolderUploadEnabled?: boolean | null | undefined;
}): CollectLinkDestination {
  return {
    id: link.id,
    dataRoomId: link.dataRoomId ?? null,
    destinationFolderId: destFolderIdFromLink(link),
    viewerFolderUploadEnabled: Boolean(link.viewerFolderUploadEnabled),
  };
}
