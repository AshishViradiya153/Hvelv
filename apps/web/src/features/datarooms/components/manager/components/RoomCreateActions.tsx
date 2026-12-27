"use client";

import { useLingui } from "@lingui/react/macro";

import { CreateSectionButton } from "@/features/content";
import { CreateFolderButton, useAddFolderToTree } from "@/features/folders";
import { useOpenFolderId } from "@/hooks/layout/useOpenFolderId";

interface RoomCreateActionsProps {
  organizationSlug: string;
  dataRoomId: string;
}

export function RoomCreateActions({
  organizationSlug,
  dataRoomId,
}: RoomCreateActionsProps) {
  const { t } = useLingui();
  const folderId = useOpenFolderId();
  const handleFolderSuccess = useAddFolderToTree();

  return (
    <>
      <CreateSectionButton
        organizationSlug={organizationSlug}
        dataRoomId={dataRoomId}
        parentFolderId={folderId}
        tooltip={t`Add Section`}
      />
      <CreateFolderButton
        organizationSlug={organizationSlug}
        parentFolderId={folderId}
        activeFilter="organization"
        dataRoomId={dataRoomId}
        onSuccess={handleFolderSuccess}
        tooltip={t`Create Folder`}
        ariaLabel={t`Create Folder`}
      />
    </>
  );
}
