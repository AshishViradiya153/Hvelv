"use client";

import { useMemo } from "react";
import { Trans, useLingui } from "@lingui/react/macro";

import { Badge } from "@hvelv/ui/components/badge";
import { Button } from "@hvelv/ui/components/button";
import { TableColumnHeader } from "@hvelv/ui/components/dataTable/columnHeader";
import { DataTable } from "@hvelv/ui/components/dataTable/tableCore";
import { Link2 } from "@hvelv/ui/components/icons";
import { ScrollText } from "@hvelv/ui/components/scrollText";
import { useDataTable } from "@hvelv/ui/hooks/useDataTable";
import type { ColumnDef } from "@hvelv/ui/types/dataTable";

import { PermsLinksEmpty } from "@/components/common/dataTableEmptyStates";
import { TabLink } from "@/features/organization";
import { PermViewerAccess } from "@/features/sharing/components/doc-perms/components/PermViewerAccess";
import {
  PermViewDownloadToggles,
  type PermissionFlags,
} from "@/features/sharing/components/doc-perms/components/ViewDownloadToggles";
import {
  PERMS_LINKS_PAGE,
  PERMS_LINKS_PER_PAGE,
} from "@/features/sharing/shared/permissions/permsParams.ts";
import type { PermsLinkRow } from "@/features/sharing/shared/permissions/permsTypes";

interface PermLinksTableProps {
  links: PermsLinkRow[];
  pageCount: number;
  perPage: number;
  downloadOnly: boolean;
  savingLinkId: string | null;
  selectedDataroomId: string | null;
  organizationSlug: string;
  className?: string | undefined;
  isLoading?: boolean | undefined;
  isFetching?: boolean | undefined;
  error?: unknown;
  onSaveLinkPermission: (linkId: string, flags: PermissionFlags) => void;
  onOpenLinkPermissions: (linkId: string) => void;
}

export function PermLinksTable({
  links,
  pageCount,
  perPage,
  downloadOnly,
  savingLinkId,
  selectedDataroomId,
  organizationSlug,
  className,
  isLoading = false,
  isFetching = false,
  error,
  onSaveLinkPermission,
  onOpenLinkPermissions,
}: PermLinksTableProps) {
  const { t } = useLingui();

  const columns = useMemo<ColumnDef<PermsLinkRow>[]>(
    () => [
      {
        id: "link",
        accessorKey: "name",
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Link`} />
        ),
        cell: ({ row }) => {
          const link = row.original;
          const linkLabel = link.name?.trim() || t`Untitled link`;
          return (
            <div className="flex max-w-[240px] min-w-0 items-center gap-2">
              <TabLink
                organizationSlug={organizationSlug}
                target={{ kind: "link", linkId: link.id }}
                name={link.name}
                className="text-foreground group flex min-w-0 items-center gap-2 font-medium underline-offset-3 hover:underline hover:decoration-dotted"
              >
                <Link2 className="text-muted-foreground h-4 w-4 shrink-0" />
                <ScrollText>{linkLabel}</ScrollText>
              </TabLink>
              {link.isGranularLink && (
                <Badge variant="outline" size="xs" className="ml-2 shrink-0">
                  <Trans>Granular</Trans>
                </Badge>
              )}
              {link.pendingReview && (
                <Badge
                  variant="outline"
                  size="xs"
                  className="shrink-0"
                  title={t`Uploaded by a visitor: hidden until it is approved or you change this permission.`}
                >
                  <Trans>Awaiting review</Trans>
                </Badge>
              )}
            </div>
          );
        },
        enableSorting: false,
      },
      {
        id: "audience",
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Audience`} />
        ),
        cell: ({ row }) => {
          const link = row.original;
          const groupName = link.groupName;
          return (
            <span className="text-muted-foreground text-sm">
              {link.audienceType === "GROUP" ? (
                groupName ? (
                  <Trans>Group · {groupName}</Trans>
                ) : (
                  <Trans>Group</Trans>
                )
              ) : link.audienceType === "TEAM" ? (
                <Trans>Team</Trans>
              ) : (
                <Trans>General</Trans>
              )}
            </span>
          );
        },
        enableSorting: false,
      },
      {
        id: "linkPermission",
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Link permission`} />
        ),
        cell: ({ row }) => {
          const link = row.original;
          if (link.permission.hasRow) {
            return (
              <PermViewDownloadToggles
                value={{
                  canView: link.permission.canView,
                  canDownload: link.permission.canDownload,
                }}
                disabled={savingLinkId === link.id}
                downloadDisabled={downloadOnly}
                onChange={(next) => onSaveLinkPermission(link.id, next)}
              />
            );
          }
          return (
            <Button
              variant="ghost"
              size="sm"
              text={t`Manage permissions`}
              onClick={() => onOpenLinkPermissions(link.id)}
            />
          );
        },
        enableSorting: false,
      },
      {
        id: "viewerAccess",
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Viewer access`} />
        ),
        cell: ({ row }) => (
          <PermViewerAccess effective={row.original.effective} />
        ),
        enableSorting: false,
      },
      {
        id: "actions",
        meta: { align: "right" },
        header: () => (
          <span className="sr-only">
            <Trans>Actions</Trans>
          </span>
        ),
        cell: ({ row }) =>
          selectedDataroomId ? (
            <div className="text-right">
              <Button
                variant="ghost"
                size="sm"
                text={t`All files`}
                onClick={() => onOpenLinkPermissions(row.original.id)}
              />
            </div>
          ) : null,
        enableSorting: false,
      },
    ],
    [
      downloadOnly,
      onOpenLinkPermissions,
      onSaveLinkPermission,
      organizationSlug,
      savingLinkId,
      selectedDataroomId,
      t,
    ],
  );

  const { table } = useDataTable({
    data: links,
    columns,
    pageCount,
    shallow: false,
    initialState: {
      pagination: { pageIndex: 0, pageSize: perPage },
    },
    queryKeys: {
      page: PERMS_LINKS_PAGE,
      perPage: PERMS_LINKS_PER_PAGE,
    },
  });

  return (
    <DataTable
      table={table}
      className={className}
      aria-busy={isLoading || isFetching || undefined}
      isLoading={isLoading}
      skeletonRowCount={perPage}
      emptyState={error ? null : <PermsLinksEmpty />}
    >
      {isLoading ? (
        <span role="status" className="sr-only">
          {t`Loading links…`}
        </span>
      ) : null}
    </DataTable>
  );
}
