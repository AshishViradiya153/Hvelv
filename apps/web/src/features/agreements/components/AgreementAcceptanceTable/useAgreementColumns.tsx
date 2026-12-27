"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import { TableColumnHeader } from "@hvelv/ui/components/dataTable/columnHeader";
import type { ColumnDef } from "@hvelv/ui/types/dataTable";

import { FormattedDateTime } from "@/components/common/FormattedDateTime";
import type { AgreementAcceptance } from "@/features/agreements/shared/acceptances";

export function useAgreementColumns(): ColumnDef<AgreementAcceptance>[] {
  const { t } = useLingui();

  return useMemo<ColumnDef<AgreementAcceptance>[]>(
    () => [
      {
        id: "viewer",
        accessorKey: "viewerEmail",
        size: 300,
        minSize: 200,
        maxSize: 9999,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Viewer`} />
        ),
        cell: ({ row }) => {
          const acceptance = row.original;
          const name = acceptance.viewerName?.trim();
          const email = acceptance.viewerEmail?.trim();

          if (!name && !email) {
            return (
              <span className="text-muted-foreground text-sm">
                {t`Anonymous viewer`}
              </span>
            );
          }

          return (
            <div className="flex min-w-0 flex-col">
              {name ? <span className="truncate">{name}</span> : null}
              {email ? (
                <span className="text-muted-foreground truncate text-xs">
                  {email}
                </span>
              ) : null}
            </div>
          );
        },
        enableSorting: false,
        meta: {
          label: t`Viewer`,
          variant: "text" as const,
        },
      },
      {
        id: "acceptedAt",
        accessorKey: "acceptedAt",
        size: 180,
        minSize: 140,
        maxSize: 240,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Accepted at`} />
        ),
        cell: ({ row }) => (
          <FormattedDateTime
            date={row.original.acceptedAt}
            className="text-muted-foreground text-sm"
            formatOptions={{
              month: "short",
              day: "numeric",
              year: "numeric",
              hour: "numeric",
              minute: "2-digit",
            }}
          />
        ),
        enableSorting: false,
        meta: {
          label: t`Accepted at`,
          variant: "text" as const,
        },
      },
      {
        id: "link",
        accessorKey: "linkName",
        size: 200,
        minSize: 140,
        maxSize: 400,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Link`} />
        ),
        cell: ({ row }) => (
          <span className="text-muted-foreground truncate text-sm">
            {row.original.linkName || t`Direct link`}
          </span>
        ),
        enableSorting: false,
        meta: {
          label: t`Link`,
          variant: "text" as const,
        },
      },
      {
        id: "version",
        accessorKey: "versionNumber",
        size: 100,
        minSize: 80,
        maxSize: 140,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Version`} />
        ),
        cell: ({ row }) => (
          <span className="text-muted-foreground text-sm">
            v{row.original.versionNumber}
          </span>
        ),
        enableSorting: false,
        meta: {
          label: t`Version`,
          variant: "text" as const,
        },
      },
      {
        id: "room",
        accessorKey: "dataRoomName",
        size: 200,
        minSize: 140,
        maxSize: 400,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Room`} />
        ),
        cell: ({ row }) => (
          <span className="text-muted-foreground truncate text-sm">
            {row.original.dataRoomName || "—"}
          </span>
        ),
        enableSorting: false,
        meta: {
          label: t`Room`,
          variant: "text" as const,
        },
      },
      {
        id: "agreement",
        accessorKey: "agreementDocumentName",
        size: 240,
        minSize: 160,
        maxSize: 9999,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Agreement`} />
        ),
        cell: ({ row }) => (
          <span className="truncate text-sm">
            {row.original.agreementDocumentName || t`Agreement`}
          </span>
        ),
        enableSorting: false,
        meta: {
          label: t`Agreement`,
          variant: "text" as const,
        },
      },
    ],
    [t],
  );
}
