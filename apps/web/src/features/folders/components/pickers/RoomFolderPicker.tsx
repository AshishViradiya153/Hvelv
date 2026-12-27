"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import type { ContentScope } from "@/features/content";
import { LazyFolderTree } from "@/features/folders/components/pickers/LazyFolderTree";

interface RoomFolderPickerProps {
  selectedFolderId: string | null;
  onSelectFolder: (folderId: string | null) => void;
  rootLabel?: string | undefined;
  scope: ContentScope;
}

export function RoomFolderPicker({
  selectedFolderId,
  onSelectFolder,
  rootLabel,
  scope,
}: RoomFolderPickerProps) {
  const { t } = useLingui();
  return (
    <div className="space-y-2">
      <div className="text-sm font-medium">
        <Trans>Destination folder</Trans>
      </div>
      <LazyFolderTree
        scope={scope}
        selectedFolderId={selectedFolderId}
        onSelectFolder={onSelectFolder}
        rootLabel={rootLabel ?? t`Dataroom root`}
      />
    </div>
  );
}
