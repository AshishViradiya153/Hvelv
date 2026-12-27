import { Plural, Trans } from "@lingui/react/macro";

import type { TransferRoomMode } from "./useSubmit";

interface DialogDescriptionProps {
  mode: TransferRoomMode;
  totalFolders: number;
  totalDocuments: number;
}

export function Description({
  mode,
  totalFolders,
  totalDocuments,
}: DialogDescriptionProps) {
  if (mode === "move") {
    return totalFolders > 0 && totalDocuments > 0 ? (
      <Trans>
        Move <Plural value={totalFolders} one="# folder" other="# folders" />{" "}
        and{" "}
        <Plural value={totalDocuments} one="# document" other="# documents" />{" "}
        to another dataroom.
      </Trans>
    ) : totalFolders > 0 ? (
      <Trans>
        Move <Plural value={totalFolders} one="# folder" other="# folders" /> to
        another dataroom, including any subfolders and files inside them.
      </Trans>
    ) : totalDocuments > 0 ? (
      <Trans>
        Move{" "}
        <Plural value={totalDocuments} one="# document" other="# documents" />{" "}
        to another dataroom.
      </Trans>
    ) : (
      <Trans>Move items to another dataroom.</Trans>
    );
  }

  return totalFolders > 0 && totalDocuments > 0 ? (
    <Trans>
      Copy <Plural value={totalFolders} one="# folder" other="# folders" /> and{" "}
      <Plural value={totalDocuments} one="# document" other="# documents" /> to
      another dataroom.
    </Trans>
  ) : totalFolders > 0 ? (
    <Trans>
      Copy <Plural value={totalFolders} one="# folder" other="# folders" /> to
      another dataroom, including any subfolders and files inside them.
    </Trans>
  ) : totalDocuments > 0 ? (
    <Trans>
      Copy{" "}
      <Plural value={totalDocuments} one="# document" other="# documents" /> to
      another dataroom.
    </Trans>
  ) : (
    <Trans>Copy items to another dataroom.</Trans>
  );
}
