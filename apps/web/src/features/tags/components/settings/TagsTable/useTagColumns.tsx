"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { TableColumnHeader } from "@hvelv/ui/components/dataTable/columnHeader";
import { createSelectColumn } from "@hvelv/ui/components/dataTable/selectColumn";
import { Tag as TagIcon, Trash2 } from "@hvelv/ui/components/icons";
import { EditIcon } from "@hvelv/ui/components/icons/EditIcon";
import type { ColumnDef } from "@hvelv/ui/types/dataTable";

import { createdAtColumn, nameColumn } from "@/features/organization";

import type { Tag } from "../../../client";
import { AttachedTagChip } from "../../AttachedTagChips";

interface TagColumnsProps {
  busy: boolean;
  openEdit: (tag: Tag) => void;
  openDelete: (tag: Tag) => void;
  canManage?: boolean | undefined;
}

export function useTagColumns({
  busy,
  openEdit,
  openDelete,
  canManage = true,
}: TagColumnsProps) {
  const { t } = useLingui();

  return useMemo<ColumnDef<Tag>[]>(
    () => [
      ...(canManage
        ? [
            createSelectColumn<Tag>({
              labels: { all: t`Select all`, row: t`Select row` },
            }),
          ]
        : []),
      nameColumn<Tag>({
        label: t`Name`,
        placeholder: t`Search tags...`,
        cell: (row) => {
          const tag = row.original;
          return (
            <AttachedTagChip
              tag={tag}
              onClick={canManage ? () => openEdit(tag) : undefined}
            />
          );
        },
      }),
      {
        id: "links",
        accessorKey: "_count.links",
        size: 100,
        minSize: 80,
        maxSize: 150,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Links`} />
        ),
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <TagIcon className="text-muted-foreground h-4 w-4" />
            <span className="text-muted-foreground">
              {row.original._count.links}
            </span>
          </div>
        ),
        enableSorting: true,
      },
      createdAtColumn<Tag>({ label: t`Created` }),
      {
        id: "actions",
        meta: { align: "right" },
        size: 60,
        minSize: 60,
        maxSize: 60,
        header: () => <span className="sr-only">{t`Actions`}</span>,
        cell: ({ row }) => {
          if (!canManage) return null;
          const tag = row.original;
          return (
            <div className="flex w-full justify-end">
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  tooltip={t`Edit`}
                  onClick={() => openEdit(tag)}
                  disabled={busy}
                  icon={<EditIcon className="h-4 w-4" />}
                />
                <Button
                  variant="ghost-destructive"
                  size="icon"
                  className="h-8 w-8"
                  tooltip={t`Delete`}
                  onClick={() => openDelete(tag)}
                  disabled={busy}
                  icon={<Trash2 className="h-4 w-4" />}
                />
              </div>
            </div>
          );
        },
        enableSorting: false,
        enableHiding: false,
      },
    ],
    [t, openDelete, openEdit, busy, canManage],
  );
}
