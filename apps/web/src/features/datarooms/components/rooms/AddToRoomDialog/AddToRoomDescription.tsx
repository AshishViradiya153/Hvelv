"use client";

import { Plural, Trans } from "@lingui/react/macro";

import type { AddToRoomMode } from "./useAddToRoomDialog";

export function AddToRoomDescription({
  mode,
  totalFolders,
  totalDocuments,
}: {
  mode: AddToRoomMode;
  totalFolders: number;
  totalDocuments: number;
}) {
  const isMove = mode === "move";

  if (totalFolders > 0 && totalDocuments > 0) {
    return isMove ? (
      <Trans>
        Move <Plural value={totalFolders} one="# folder" other="# folders" />{" "}
        and{" "}
        <Plural value={totalDocuments} one="# document" other="# documents" />{" "}
        into a dataroom. They will no longer appear in All Documents.
      </Trans>
    ) : (
      <Trans>
        Add <Plural value={totalFolders} one="# folder" other="# folders" /> and{" "}
        <Plural value={totalDocuments} one="# document" other="# documents" />{" "}
        to a dataroom.
      </Trans>
    );
  }
  if (totalFolders > 0) {
    return isMove ? (
      <Trans>
        Move <Plural value={totalFolders} one="# folder" other="# folders" />{" "}
        into a dataroom, including any subfolders and files inside them. They
        will no longer appear in All Documents.
      </Trans>
    ) : (
      <Trans>
        Add <Plural value={totalFolders} one="# folder" other="# folders" /> to
        a dataroom, including any subfolders and files inside them.
      </Trans>
    );
  }
  if (totalDocuments > 0) {
    return isMove ? (
      <Trans>
        Move{" "}
        <Plural value={totalDocuments} one="# document" other="# documents" />{" "}
        into a dataroom. They will no longer appear in All Documents.
      </Trans>
    ) : (
      <Trans>
        Add{" "}
        <Plural value={totalDocuments} one="# document" other="# documents" />{" "}
        to a dataroom.
      </Trans>
    );
  }
  return isMove ? (
    <Trans>Move items into a dataroom.</Trans>
  ) : (
    <Trans>Add items to a dataroom.</Trans>
  );
}
