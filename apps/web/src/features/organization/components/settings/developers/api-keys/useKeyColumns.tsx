"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import { Badge } from "@hvelv/ui/components/badge";
import { Button } from "@hvelv/ui/components/button";
import { TableColumnHeader } from "@hvelv/ui/components/dataTable/columnHeader";
import { Trash2 } from "@hvelv/ui/components/icons";
import type { ColumnDef } from "@hvelv/ui/types/dataTable";

import { FormattedDateTime } from "@/components/common/FormattedDateTime";
import type { ApiKey } from "@/hooks/query/api-keys/useApiKeys";

type KeyStatus = "active" | "expired";

function statusOf(item: ApiKey): KeyStatus {
  if (item.expiresAt && new Date(item.expiresAt).getTime() <= Date.now())
    return "expired";
  return "active";
}

function StatusBadge({ item }: { item: ApiKey }) {
  const { t } = useLingui();
  const status = statusOf(item);
  if (status === "expired")
    return <Badge variant="warning">{t`Expired`}</Badge>;
  return <Badge variant="success">{t`Active`}</Badge>;
}

interface KeyColumnsProps {
  onDelete: (key: ApiKey) => void;
}

export function useKeyColumns({ onDelete }: KeyColumnsProps) {
  const { t } = useLingui();

  return useMemo<ColumnDef<ApiKey>[]>(
    () => [
      {
        id: "name",
        accessorKey: "name",
        size: 300,
        minSize: 200,
        maxSize: 500,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Name`} />
        ),
        cell: ({ row }) => (
          <span className="flex items-center gap-2">
            <span className="text-foreground font-medium">
              {row.original.name}
            </span>
            {row.original.owner === "personal" ? (
              <Badge size="xs" variant="secondary">
                {t`Personal`}
              </Badge>
            ) : null}
          </span>
        ),
        enableColumnFilter: true,
        enableSorting: true,
        meta: {
          label: t`Name`,
          variant: "text" as const,
          placeholder: t`Search API keys...`,
        },
      },
      {
        id: "keyPrefix",
        accessorKey: "keyPrefix",
        size: 140,
        minSize: 100,
        maxSize: 180,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Prefix`} />
        ),
        cell: ({ row }) => (
          <span className="text-muted-foreground font-mono">
            {row.original.keyPrefix}…
          </span>
        ),
        enableSorting: false,
      },
      {
        id: "role",
        accessorKey: "role",
        size: 130,
        minSize: 100,
        maxSize: 160,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Role`} />
        ),
        cell: () => (
          <span className="text-muted-foreground text-sm">{t`Admin`}</span>
        ),
        enableSorting: false,
      },
      {
        id: "expiresAt",
        accessorKey: "expiresAt",
        size: 150,
        minSize: 120,
        maxSize: 200,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Expires`} />
        ),
        cell: ({ row }) =>
          row.original.expiresAt ? (
            <FormattedDateTime
              date={row.original.expiresAt}
              className="text-muted-foreground text-sm"
            />
          ) : (
            <span className="text-muted-foreground text-sm">{t`Never`}</span>
          ),
        enableSorting: true,
      },
      {
        id: "lastUsedAt",
        accessorKey: "lastUsedAt",
        size: 150,
        minSize: 120,
        maxSize: 200,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Last used`} />
        ),
        cell: ({ row }) =>
          row.original.lastUsedAt ? (
            <FormattedDateTime
              date={row.original.lastUsedAt}
              className="text-muted-foreground text-sm"
            />
          ) : (
            <span className="text-muted-foreground text-sm">-</span>
          ),
        enableSorting: true,
      },
      {
        id: "createdAt",
        accessorKey: "createdAt",
        size: 150,
        minSize: 120,
        maxSize: 200,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Created`} />
        ),
        cell: ({ row }) => (
          <FormattedDateTime
            date={row.original.createdAt}
            className="text-muted-foreground text-sm"
          />
        ),
        enableSorting: true,
      },
      {
        id: "status",
        accessorFn: (row) => statusOf(row),
        size: 120,
        minSize: 100,
        maxSize: 150,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Status`} />
        ),
        cell: ({ row }) => <StatusBadge item={row.original} />,
        enableColumnFilter: true,
        enableSorting: false,
        meta: {
          label: t`Status`,
          variant: "select" as const,
          align: "center",
          options: [
            { label: t`Active`, value: "active" },
            { label: t`Expired`, value: "expired" },
          ],
        },
      },
      {
        id: "actions",
        meta: { align: "right" },
        size: 60,
        minSize: 60,
        maxSize: 60,
        header: () => <span className="sr-only">{t`Actions`}</span>,
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="flex w-full justify-end gap-1">
              <Button
                variant="ghost-destructive"
                size="icon"
                className="h-8 w-8"
                tooltip={t`Delete`}
                onClick={() => onDelete(item)}
                icon={<Trash2 className="h-4 w-4" />}
              />
            </div>
          );
        },
        enableSorting: false,
        enableHiding: false,
      },
    ],
    [t, onDelete],
  );
}
