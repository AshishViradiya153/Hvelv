"use client";

import type { ReactNode } from "react";
import { Plural } from "@lingui/react/macro";

import { Folder } from "@hvelv/ui/components/icons";
import { ScrollText } from "@hvelv/ui/components/scrollText";
import { NAME_COLUMN_WIDTH, NAME_LINK_CLASS } from "@hvelv/ui/lib/dataTable";
import { cn } from "@hvelv/ui/lib/utils";

import { HoverPrefetchLink as Link } from "@/components/common/HoverPrefetchLink";
import { TabLink } from "@/features/organization";
import type { ContentFilter } from "@/lib/constants";
import type { LibraryFolder, RoomFolder } from "@/lib/types/content";
import { getPersonalFolderUrl } from "@/lib/utils/routes/orgDocumentsRoutes";

interface FolderNameCellProps {
  folder: LibraryFolder | RoomFolder;
  organizationSlug: string;
  activeFilter: ContentFilter;
  space?: "library" | "personal" | undefined;
  isDataroom: boolean;
  dataroomId?: string | undefined;
  showSubtreeCounts?: boolean | undefined;
}

function FolderCounts({
  counts,
}: {
  counts: { documents: number; folders: number };
}) {
  const { documents, folders } = counts;
  if (documents === 0 && folders === 0) return null;

  return (
    <span className="text-muted-foreground mt-0.5 block truncate pl-7 text-xs">
      {documents > 0 ? (
        <Plural value={documents} one="# document" other="# documents" />
      ) : null}
      {documents > 0 && folders > 0 ? <span aria-hidden> · </span> : null}
      {folders > 0 ? (
        <Plural value={folders} one="# folder" other="# folders" />
      ) : null}
    </span>
  );
}

export function FolderNameCell({
  folder,
  organizationSlug,
  activeFilter,
  space = "library",
  isDataroom,
  dataroomId,
  showSubtreeCounts = false,
}: FolderNameCellProps) {
  const roomId = isDataroom ? dataroomId : undefined;
  const className = cn(NAME_COLUMN_WIDTH.cellClassName, NAME_LINK_CLASS);
  let link: ReactNode;

  if (space === "personal") {
    link =
      activeFilter === "deleted" ? (
        <Link
          href={getPersonalFolderUrl(organizationSlug, folder.id, {
            inTrash: true,
          })}
          className={className}
        >
          <Folder className="h-5 w-5 shrink-0" />
          <ScrollText>{folder.name}</ScrollText>
        </Link>
      ) : (
        <TabLink
          organizationSlug={organizationSlug}
          target={{ kind: "personal-folder", folderId: folder.id }}
          name={folder.name}
          className={className}
        >
          <Folder className="h-5 w-5 shrink-0" />
          <ScrollText>{folder.name}</ScrollText>
        </TabLink>
      );
  } else {
    link = (
      <TabLink
        organizationSlug={organizationSlug}
        target={
          roomId
            ? {
                kind: "dataroom-folder",
                folderId: folder.id,
                dataroomId: roomId,
              }
            : {
                kind: "org-folder",
                folderId: folder.id,
                contentFilter: activeFilter,
              }
        }
        name={folder.name}
        className={className}
      >
        <Folder className="h-5 w-5 shrink-0" />
        <ScrollText>{folder.name}</ScrollText>
      </TabLink>
    );
  }

  return (
    <div className="flex max-w-full min-w-0 flex-col justify-center">
      {link}
      {showSubtreeCounts ? (
        <FolderCounts counts={folder.subtreeCounts} />
      ) : null}
    </div>
  );
}
