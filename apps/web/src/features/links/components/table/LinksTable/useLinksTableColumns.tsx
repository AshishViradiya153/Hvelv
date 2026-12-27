"use client";

import { useLingui } from "@lingui/react/macro";

import { TableColumnHeader } from "@hvelv/ui/components/dataTable/columnHeader";
import { createSelectColumn } from "@hvelv/ui/components/dataTable/selectColumn";
import { NAME_COLUMN_WIDTH } from "@hvelv/ui/lib/dataTable";
import type { ColumnDef } from "@hvelv/ui/types/dataTable";

import { FormattedDateTime } from "@/components/common/FormattedDateTime";
import type { Link } from "@/features/links/hooks/useLinks";
import { TagsCell } from "@/features/tags";

import { resolveLinkUrl } from "../../utils/linkUrl";
import { LinkCell, ViewsCell } from "../LinksTable.cells";
import { NameCell } from "./NameCell";
import { RowActionsCell } from "./RowActionsCell";
import { SecurityCell } from "./SecurityCell";
import type { LinksTableActionsApi } from "./useLinksTableActions";
import type { LinksTableStateApi } from "./useLinksTableState";

export interface LinksTableColumnsApi {
  state: LinksTableStateApi;
  actions: LinksTableActionsApi;
  readOnly: boolean;
}

export function useLinksTableColumns({
  state,
  actions,
  readOnly,
}: LinksTableColumnsApi): ColumnDef<Link>[] {
  const { t } = useLingui();
  const {
    fileRequestMode,
    copiedLinkId,
    expandedRows,
    selectedLinkTagIds,
    getViewCount,
    toggleLinkTag,
    toggleRowExpanded,
    handleCopyLink,
  } = state;
  const { handleSingleLinkAssignTags } = actions;

  const allColumns: ColumnDef<Link>[] = [
    createSelectColumn<Link>({
      labels: { all: t`Select all`, row: t`Select row` },
      disabled: readOnly,
    }),
    {
      id: "name",
      accessorKey: "name",
      size: 150,
      minSize: 100,
      maxSize: NAME_COLUMN_WIDTH.maxSize,
      header: ({ column }) => (
        <TableColumnHeader column={column} label={t`Name`} />
      ),
      cell: ({ row }) => (
        <NameCell
          link={row.original}
          organizationSlug={state.organizationSlug}
          fileRequestMode={fileRequestMode}
          expandedRows={expandedRows}
          getViewCount={getViewCount}
          onToggleExpand={toggleRowExpanded}
        />
      ),
      enableSorting: true,
      enableColumnFilter: true,
      meta: {
        label: t`Name`,
        variant: "text" as const,
        placeholder: t`Search links...`,
      },
    },
    {
      id: "link",
      size: 260,
      minSize: 200,
      maxSize: 360,
      header: ({ column }) => (
        <TableColumnHeader column={column} label={t`Link`} />
      ),
      cell: ({ row }) => {
        const link = row.original;
        const isCopied = copiedLinkId === link.id;
        const linkUrl = resolveLinkUrl(link);

        return (
          <LinkCell
            link={link}
            linkUrl={linkUrl}
            isCopied={isCopied}
            onCopy={handleCopyLink}
            disabled={readOnly}
          />
        );
      },
      enableSorting: false,
    },
    {
      id: "security",
      size: 120,
      minSize: 100,
      maxSize: 150,
      header: ({ column }) => (
        <TableColumnHeader column={column} label={t`Security`} />
      ),
      cell: ({ row }) => <SecurityCell link={row.original} />,
      enableSorting: false,
    },
    {
      id: "views",
      accessorFn: (row: Link) => getViewCount(row),
      size: 120,
      minSize: 100,
      maxSize: 150,
      header: ({ column }) => (
        <div className="flex w-full justify-center">
          <TableColumnHeader column={column} label={t`Activity`} />
        </div>
      ),
      cell: ({ row }) => {
        const link = row.original;
        const count = getViewCount(link);
        const isExpanded = expandedRows.has(link.id);

        return (
          <ViewsCell
            count={count}
            invitationCount={link._count.invitationCampaigns}
            isExpanded={isExpanded}
            onToggleExpand={(e: React.MouseEvent) => {
              e.stopPropagation();
              toggleRowExpanded(link.id);
            }}
          />
        );
      },
      enableSorting: true,
      sortFn: (rowA: { original: Link }, rowB: { original: Link }) => {
        const countA = getViewCount(rowA.original);
        const countB = getViewCount(rowB.original);
        return countA - countB;
      },
    },
    {
      id: "tagNames",
      accessorFn: (row: Link) => {
        const tags = row.tags;
        return tags.map((tag: { name: string }) => tag.name).join(",");
      },
      size: 200,
      minSize: 150,
      maxSize: 300,
      header: ({ column }) => (
        <TableColumnHeader column={column} label={t`Tags`} />
      ),
      cell: ({ row }) => {
        const linkTags = row.original.tags;

        return (
          <TagsCell
            tags={linkTags}
            isTagFiltered={(tag) => selectedLinkTagIds.includes(tag.id)}
            onToggleTag={(tag, e) => {
              e?.stopPropagation();
              toggleLinkTag(tag.id);
            }}
            onAssignTags={() => handleSingleLinkAssignTags(row.original)}
          />
        );
      },
      enableSorting: false,
      enableColumnFilter: false,
    },
    {
      id: "updatedAt",
      accessorKey: "updatedAt",
      size: 150,
      minSize: 130,
      maxSize: 180,
      header: ({ column }) => (
        <div className="flex w-full justify-center">
          <TableColumnHeader column={column} label={t`Updated At`} />
        </div>
      ),
      enableSorting: true,
      cell: ({ row }) => {
        return (
          <div className="flex w-full justify-center">
            <FormattedDateTime
              date={row.original.updatedAt}
              className="text-muted-foreground text-sm"
            />
          </div>
        );
      },
    },
    {
      id: "actions",
      meta: { align: "right" },
      size: 100,
      minSize: 80,
      maxSize: 120,
      header: () => <span className="sr-only">{t`Actions`}</span>,
      cell: ({ row }) => (
        <RowActionsCell
          link={row.original}
          api={{ state, actions, readOnly }}
        />
      ),
      enableSorting: false,
      enableHiding: false,
    },
  ];

  if (fileRequestMode) {
    return allColumns.filter((col) => col.id !== "views");
  }
  return allColumns;
}
