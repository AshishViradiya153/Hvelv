"use client";

import { Folder, Link as LinkIcon } from "@hvelv/ui/components/icons";
import { DataroomFolderIcon } from "@hvelv/ui/components/icons/DataroomFolderIcon";

import { DocumentTypeIcon } from "@/features/documents";

import type { TabKind } from "../../shell/types";

const TAB_ICON_CLASS = "size-3.5 shrink-0 opacity-70";

export function TabKindIcon({
  kind,
  documentIcon,
}: {
  kind: TabKind;
  documentIcon?: string | undefined;
}) {
  if (kind === "document") {
    return (
      <DocumentTypeIcon
        value={documentIcon}
        className={TAB_ICON_CLASS}
        size={14}
      />
    );
  }
  if (kind === "dataroom-folder") {
    return <DataroomFolderIcon className={TAB_ICON_CLASS} aria-hidden />;
  }
  if (kind === "link") {
    return <LinkIcon className={TAB_ICON_CLASS} aria-hidden size={14} />;
  }
  return <Folder className={TAB_ICON_CLASS} aria-hidden />;
}
