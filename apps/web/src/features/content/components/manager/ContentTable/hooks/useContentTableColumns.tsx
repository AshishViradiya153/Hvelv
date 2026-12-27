"use client";

import * as React from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useLingui } from "@lingui/react/macro";

import { TableColumnHeader } from "@hvelv/ui/components/dataTable/columnHeader";
import { createSelectColumn } from "@hvelv/ui/components/dataTable/selectColumn";
import {
  Eye,
  GripVertical,
  Link as LinkIcon,
  type LucideIcon,
} from "@hvelv/ui/components/icons";
import { SortableItemHandle } from "@hvelv/ui/components/sortable";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@hvelv/ui/components/tooltip";
import { NAME_COLUMN_WIDTH } from "@hvelv/ui/lib/dataTable";
import type { ColumnDef } from "@hvelv/ui/types/dataTable";

import { FormattedDateTime } from "@/components/common/FormattedDateTime";
import { SectionNameCell } from "@/features/content/components/sections/SectionNameCell";
import { SectionRowActionsCell } from "@/features/content/components/sections/SectionRowActionsCell";
import type {
  ContentNodeDocumentRow,
  ContentNodeFolderRow,
  ContentNodeRow,
  ContentNodeSectionRow,
} from "@/features/content/server/queries/shared/contentNodes";
import {
  clearPendingSectionRename,
  peekPendingSectionRename,
  subscribeSectionRename,
} from "@/features/content/shared/tables/params/sectionIntent.ts";
import { DataroomIconWithTooltip } from "@/features/datarooms";
import {
  DocumentAddedByViewerCell,
  DocumentNameCell,
  DocumentRowActionsCell,
  type DocumentsTableColumnsApi,
} from "@/features/documents";
import {
  FolderNameCell,
  FolderRowActionsCell,
  type useFolderRowActions,
} from "@/features/folders";
import {
  createContentTagsColumn,
  type useContentTagsColumn,
} from "@/features/tags";
import type { ContentFilter } from "@/lib/constants";
import {
  type LibraryFolder,
  type RoomDocument,
  type RoomFolder,
} from "@/lib/types/content";
import type { LibraryDocument } from "@/lib/types/document";
import {
  docAddedBySortKey,
  type DocumentAddedByRow,
} from "@/lib/utils/documentAddedByDisplay";
import { getDataroomDocDetailUrl } from "@/lib/utils/routes/dataroomRoutes";
import { getOrgDocDetailUrl } from "@/lib/utils/routes/orgDocumentsRoutes";

export type ContentTableRow = ContentNodeRow;

function isFolderRow(row: ContentNodeRow): row is ContentNodeFolderRow {
  return row.kind === "folder";
}

function isSectionRow(row: ContentNodeRow): row is ContentNodeSectionRow {
  return row.kind === "section";
}

export function toFolderItem(
  row: ContentNodeFolderRow,
  isDataroom: boolean,
): LibraryFolder | RoomFolder {
  if (isDataroom) {
    return {
      id: row.nodeId,
      name: row.name,
      parentId: row.parentId,
      position: row.position,
      indexNumber: row.indexNumber,
      createdAt: row.createdAt,
      deletedAt: row.deletedAt,
      owner: row.owner,
      uploadedByViewer: row.uploadedByViewer,
      subtreeCounts: row.subtreeCounts,
      tagIds: row.tagIds,
    } satisfies RoomFolder;
  }
  return {
    id: row.nodeId,
    name: row.name,
    createdAt: row.createdAt,
    deletedAt: row.deletedAt,
    owner: row.owner,
    uploadedByViewer: row.uploadedByViewer,
    subtreeCounts: row.subtreeCounts,
    tagIds: row.tagIds,
  } satisfies LibraryFolder;
}

export function toDocumentItem(
  row: ContentNodeDocumentRow,
  isDataroom: boolean,
): LibraryDocument | RoomDocument {
  if (isDataroom) {
    return {
      id: row.documentId,
      nodeId: row.nodeId,
      name: row.name,
      parentId: row.parentId,
      position: row.position,
      indexNumber: row.indexNumber,
      createdAt: row.createdAt,
      deletedAt: row.deletedAt,
      type: row.type,
      contentType: row.contentType,
      convertedPdfPath: row.convertedPdfPath ?? null,
      isAgreement: row.isAgreement,
      libraryVisible: row.libraryVisible,
      downloadOnly: row.downloadOnly,
      owner: row.owner,
      uploadedByViewer: row.uploadedByViewer,
      sourceLink: row.sourceLink,
      _count: { links: row.linkCount, views: row.viewCount },
      tagIds: row.tagIds,
    } satisfies RoomDocument;
  }
  return {
    id: row.documentId,
    nodeId: row.nodeId,
    name: row.name,
    parentId: row.parentId,
    createdAt: row.createdAt,
    deletedAt: row.deletedAt,
    type: row.type,
    contentType: row.contentType,
    pageCount: row.pageCount,
    convertedPdfPath: row.convertedPdfPath ?? null,
    isAgreement: row.isAgreement,
    libraryVisible: row.libraryVisible,
    downloadOnly: row.downloadOnly,
    owner: row.owner,
    uploadedByViewer: row.uploadedByViewer,
    sourceLink: row.sourceLink,
    _count: { links: row.linkCount, views: row.viewCount },
    datarooms: row.datarooms,
    tagIds: row.tagIds,
  } satisfies LibraryDocument;
}

function addedByRow(row: ContentNodeRow): DocumentAddedByRow {
  return { owner: row.owner, uploadedByViewer: row.uploadedByViewer };
}

function Dash(): React.ReactElement {
  return <span className="text-muted-foreground text-sm">-</span>;
}

function CountCell({
  icon: Icon,
  value,
  href,
}: {
  icon: LucideIcon;
  value: number;
  href?: string | undefined;
}): React.ReactElement {
  const content = (
    <>
      <Icon className="text-muted-foreground h-3.5 w-3.5" />
      <span className="text-muted-foreground">{value}</span>
    </>
  );
  return (
    <div className="flex w-full items-center justify-center gap-1.5 text-sm">
      {href ? (
        <Link
          href={href}
          className="flex items-center gap-1.5 rounded-sm hover:underline"
          onClick={(event) => event.stopPropagation()}
        >
          {content}
        </Link>
      ) : (
        content
      )}
    </div>
  );
}

function Center({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex w-full items-center justify-center">{children}</div>
  );
}

function centeredDash(): React.ReactElement {
  return (
    <Center>
      <Dash />
    </Center>
  );
}

function countSortValue(
  item: ContentNodeRow,
  key: "linkCount" | "viewCount",
): number {
  return item.kind === "document" ? item[key] : -1;
}

function Blank(): null {
  return null;
}

interface ContentTableColumnsOptions {
  organizationSlug: string;
  activeFilter: ContentFilter;
  isDataroom: boolean;
  dataroomId?: string | undefined;
  rowActions: ReturnType<typeof useFolderRowActions>;
  documentsApi: DocumentsTableColumnsApi;
  contentTagsColumn: ReturnType<typeof useContentTagsColumn<ContentTableRow>>;
  space?: "library" | "personal" | undefined;
  disableActions?: boolean | undefined;
  canReorder?: boolean | undefined;
  reorderLabel?: string | undefined;
}

export function useContentTableColumns({
  organizationSlug,
  activeFilter,
  isDataroom,
  dataroomId,
  space = "library",
  disableActions = false,
  rowActions,
  documentsApi,
  contentTagsColumn,
  canReorder = false,
  reorderLabel,
}: ContentTableColumnsOptions): ColumnDef<ContentTableRow>[] {
  const { t } = useLingui();
  const dragLabel = reorderLabel ?? t`Reorder`;
  const [editingSectionId, setEditingSectionId] = useState<string | null>(() =>
    peekPendingSectionRename(),
  );

  useEffect(() => subscribeSectionRename(setEditingSectionId), []);

  const detailTabHref = useCallback(
    (item: ContentNodeDocumentRow, tab: string) =>
      isDataroom && dataroomId
        ? getDataroomDocDetailUrl(
            organizationSlug,
            dataroomId,
            item.documentId,
            {
              tab,
            },
          )
        : getOrgDocDetailUrl(organizationSlug, item.documentId, { tab }),
    [dataroomId, isDataroom, organizationSlug],
  );

  const startSectionRename = useCallback((sectionId: string) => {
    setEditingSectionId(sectionId);
  }, []);

  return useMemo(
    () => [
      ...(disableActions
        ? []
        : [
            createSelectColumn<ContentTableRow>({
              labels: { all: t`Select all`, row: t`Select row` },
              size: 40,
              isolatePointer: true,
            }),
          ]),
      ...(isDataroom
        ? ([
            {
              id: "index",
              accessorFn: (row) => row.indexNumber,
              size: 48,
              minSize: 48,
              maxSize: 56,
              header: () => (
                <div className="flex w-full justify-center">
                  <span className="text-muted-foreground font-medium">#</span>
                </div>
              ),
              cell: ({ row }) => {
                const item = row.original;
                const indexLabel =
                  item.indexNumber != null ? (
                    `${item.indexNumber}.0`
                  ) : isSectionRow(item) ? (
                    <Blank />
                  ) : (
                    <Dash />
                  );
                if (!canReorder) {
                  return (
                    <div className="flex w-full items-center justify-center">
                      <span className="text-muted-foreground text-sm tabular-nums">
                        {indexLabel}
                      </span>
                    </div>
                  );
                }
                return (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <div className="relative flex items-center justify-center">
                        <span
                          aria-hidden
                          className="text-muted-foreground text-sm tabular-nums transition-opacity group-focus-within:opacity-0 group-hover:opacity-0 group-data-dragging:opacity-0 [@media(hover:none)]:opacity-0"
                        >
                          {indexLabel}
                        </span>
                        <SortableItemHandle
                          type="button"
                          className="text-muted-foreground hover:text-foreground hover:bg-accent focus-visible:bg-accent data-dragging:text-primary absolute inset-0 m-auto flex size-8 cursor-grab touch-none items-center justify-center rounded-md opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 focus-visible:opacity-100 active:cursor-grabbing data-dragging:opacity-100 [@media(hover:none)]:opacity-100"
                          aria-label={`${dragLabel} ${item.name}`}
                          data-no-drag="true"
                        >
                          <GripVertical className="size-4" aria-hidden />
                        </SortableItemHandle>
                      </div>
                    </TooltipTrigger>
                    <TooltipContent side="top">
                      <p>{t`Drag to reorder`}</p>
                    </TooltipContent>
                  </Tooltip>
                );
              },
              enableSorting: false,
              enableColumnFilter: false,
              enableHiding: false,
            },
          ] as ColumnDef<ContentTableRow>[])
        : []),
      {
        id: "cNm",
        accessorKey: "name",
        size: NAME_COLUMN_WIDTH.size,
        minSize: NAME_COLUMN_WIDTH.minSize,
        maxSize: NAME_COLUMN_WIDTH.maxSize,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Name`} />
        ),
        cell: ({ row }) => {
          const item = row.original;
          if (isSectionRow(item)) {
            return (
              <SectionNameCell
                section={item}
                organizationSlug={organizationSlug}
                dataRoomId={dataroomId}
                space={space}
                editing={editingSectionId === item.nodeId}
                setEditingId={(sectionId) => {
                  if (!sectionId) {
                    clearPendingSectionRename(item.nodeId);
                  }
                  setEditingSectionId(sectionId);
                }}
                readOnly={activeFilter === "deleted"}
              />
            );
          }
          if (isFolderRow(item)) {
            return (
              <FolderNameCell
                folder={toFolderItem(item, isDataroom)}
                organizationSlug={organizationSlug}
                activeFilter={activeFilter}
                space={space}
                isDataroom={isDataroom}
                dataroomId={dataroomId}
                showSubtreeCounts
              />
            );
          }
          return (
            <DocumentNameCell
              document={toDocumentItem(item, isDataroom)}
              organizationSlug={organizationSlug}
              dataroomId={dataroomId}
            />
          );
        },
        enableColumnFilter: true,
        meta: {
          label: t`Name`,
          variant: "text" as const,
          placeholder: t`Filter by name...`,
        },
      },
      ...(activeFilter !== "deleted"
        ? ([
            {
              id: "addedBy",
              accessorKey: "owner",
              size: 180,
              minSize: 150,
              maxSize: 220,
              header: ({ column }) => (
                <div className="flex w-full justify-center">
                  <TableColumnHeader column={column} label={t`Added By`} />
                </div>
              ),
              cell: ({ row }) => {
                if (isSectionRow(row.original)) return <Blank />;
                return (
                  <DocumentAddedByViewerCell
                    doc={addedByRow(row.original)}
                    align="center"
                  />
                );
              },
              enableSorting: true,
              sortFn: (rowA, rowB) =>
                docAddedBySortKey(addedByRow(rowA.original)).localeCompare(
                  docAddedBySortKey(addedByRow(rowB.original)),
                ),
            },
          ] as ColumnDef<ContentTableRow>[])
        : []),
      (() => {
        const tagsCol =
          createContentTagsColumn<ContentTableRow>(contentTagsColumn);
        const baseCell = tagsCol.cell;
        return {
          ...tagsCol,
          cell: (ctx) => {
            if (isSectionRow(ctx.row.original)) return <Blank />;
            const rendered: unknown =
              typeof baseCell === "function" ? baseCell(ctx) : null;
            return rendered as React.ReactNode;
          },
        } satisfies ColumnDef<ContentTableRow>;
      })(),
      {
        id: "links",
        accessorKey: "linkCount",
        size: 100,
        minSize: 80,
        maxSize: 120,
        header: ({ column }) => (
          <div className="flex w-full justify-center">
            <TableColumnHeader column={column} label={t`Links`} />
          </div>
        ),
        cell: ({ row }) => {
          const item = row.original;
          if (isSectionRow(item)) return <Blank />;
          if (isFolderRow(item)) return centeredDash();
          return (
            <CountCell
              icon={LinkIcon}
              value={item.linkCount}
              href={detailTabHref(item, "permissions")}
            />
          );
        },
        enableSorting: true,
        sortFn: (rowA, rowB) =>
          countSortValue(rowA.original, "linkCount") -
          countSortValue(rowB.original, "linkCount"),
      },
      {
        id: "views",
        accessorKey: "viewCount",
        size: 100,
        minSize: 80,
        maxSize: 120,
        header: ({ column }) => (
          <div className="flex w-full justify-center">
            <TableColumnHeader column={column} label={t`Views`} />
          </div>
        ),
        cell: ({ row }) => {
          const item = row.original;
          if (isSectionRow(item)) return <Blank />;
          if (isFolderRow(item)) return centeredDash();
          return (
            <CountCell
              icon={Eye}
              value={item.viewCount}
              href={detailTabHref(item, "analytics")}
            />
          );
        },
        enableSorting: true,
        sortFn: (rowA, rowB) =>
          countSortValue(rowA.original, "viewCount") -
          countSortValue(rowB.original, "viewCount"),
      },
      ...(!isDataroom
        ? ([
            {
              id: "dataroom",
              size: 100,
              minSize: 80,
              maxSize: 120,
              header: ({ column }) => (
                <div className="flex w-full justify-center">
                  <TableColumnHeader column={column} label={t`Dataroom`} />
                </div>
              ),
              cell: ({ row }) => {
                const item = row.original;
                if (isSectionRow(item)) return <Blank />;
                if (isFolderRow(item)) return centeredDash();
                return (
                  <div className="flex w-full items-center justify-center">
                    <DataroomIconWithTooltip
                      organizationSlug={organizationSlug}
                      datarooms={item.datarooms}
                    />
                  </div>
                );
              },
              enableSorting: false,
            },
          ] as ColumnDef<ContentTableRow>[])
        : []),
      ...(activeFilter === "deleted"
        ? ([
            {
              id: "deletedAt",
              accessorKey: "deletedAt",
              size: 150,
              minSize: 130,
              maxSize: 180,
              header: ({ column }) => (
                <div className="flex w-full justify-center">
                  <TableColumnHeader column={column} label={t`Deleted At`} />
                </div>
              ),
              cell: ({ row }) => {
                if (isSectionRow(row.original)) return <Blank />;
                const date = row.original.deletedAt;
                return (
                  <div className="flex w-full justify-center">
                    {date ? (
                      <FormattedDateTime
                        date={date}
                        className="text-muted-foreground text-sm"
                      />
                    ) : (
                      <Dash />
                    )}
                  </div>
                );
              },
              enableSorting: true,
            },
          ] as ColumnDef<ContentTableRow>[])
        : ([
            {
              id: "createdAt",
              accessorKey: "createdAt",
              size: 150,
              minSize: 130,
              maxSize: 180,
              header: ({ column }) => (
                <div className="flex w-full justify-center">
                  <TableColumnHeader column={column} label={t`Created At`} />
                </div>
              ),
              cell: ({ row }) => {
                if (isSectionRow(row.original)) return <Blank />;
                return (
                  <div className="flex w-full justify-center">
                    <FormattedDateTime
                      date={row.original.createdAt}
                      className="text-muted-foreground text-sm"
                    />
                  </div>
                );
              },
              enableSorting: true,
            },
          ] as ColumnDef<ContentTableRow>[])),
      ...(disableActions
        ? []
        : ([
            {
              id: "actions",
              meta: { align: "right" },
              size: 72,
              header: () => <span className="sr-only">{t`Actions`}</span>,
              cell: ({ row }) => {
                const item = row.original;
                const content = isSectionRow(item) ? (
                  <SectionRowActionsCell
                    section={item}
                    dataRoomId={dataroomId}
                    activeFilter={activeFilter}
                    rowActions={rowActions}
                    onStartRename={startSectionRename}
                  />
                ) : isFolderRow(item) ? (
                  <FolderRowActionsCell
                    folder={toFolderItem(item, isDataroom)}
                    rowActions={rowActions}
                  />
                ) : (
                  <DocumentRowActionsCell
                    document={toDocumentItem(item, isDataroom)}
                    api={documentsApi}
                  />
                );
                return (
                  <div
                    role="presentation"
                    data-no-drag="true"
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={(event) => event.stopPropagation()}
                  >
                    {content}
                  </div>
                );
              },
              enableSorting: false,
              enableHiding: false,
            },
          ] as ColumnDef<ContentTableRow>[])),
    ],
    [
      activeFilter,
      canReorder,
      contentTagsColumn,
      dataroomId,
      detailTabHref,
      disableActions,
      documentsApi,
      dragLabel,
      editingSectionId,
      isDataroom,
      organizationSlug,
      space,
      rowActions,
      startSectionRename,
      t,
    ],
  );
}
