"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { TableColumnHeader } from "@hvelv/ui/components/dataTable/columnHeader";
import { createSelectColumn } from "@hvelv/ui/components/dataTable/selectColumn";
import {
  AlertTriangle,
  Star,
  StarOff,
  Trash2,
} from "@hvelv/ui/components/icons";
import { EditIcon } from "@hvelv/ui/components/icons/EditIcon";
import { ScrollText } from "@hvelv/ui/components/scrollText";
import type { ColumnDef } from "@hvelv/ui/types/dataTable";

import { HoverPrefetchLink as Link } from "@/components/common/HoverPrefetchLink";
import { createdAtColumn, nameColumn } from "@/features/organization";
import type { LinkPreset } from "@/features/sharing";
import { settingsEditUrl } from "@/lib/utils/routes/settingsRoutes";

interface LinkPresetColumnsProps {
  organizationSlug: string;
  isPending: boolean;
  agreementIssueIds: Set<string>;
  handleSetDefault: (linkPreset: LinkPreset) => void;
  handleUnsetDefault: (linkPreset: LinkPreset) => void;
  handleDeleteClick: (linkPreset: LinkPreset) => void;
}

export function useLinkPresetColumns({
  organizationSlug,
  isPending,
  agreementIssueIds,
  handleSetDefault,
  handleUnsetDefault,
  handleDeleteClick,
}: LinkPresetColumnsProps) {
  const { t } = useLingui();
  const router = useRouter();

  return useMemo<ColumnDef<LinkPreset>[]>(
    () => [
      createSelectColumn<LinkPreset>({
        labels: { all: t`Select all`, row: t`Select row` },
      }),
      nameColumn<LinkPreset>({
        label: t`Name`,
        placeholder: t`Search...`,
        cell: (row) => {
          const linkPreset = row.original;
          const hasAgreementIssue = agreementIssueIds.has(linkPreset.id);
          return (
            <Link
              href={settingsEditUrl(
                organizationSlug,
                "linkpreset",
                linkPreset.id,
              )}
              className="group text-foreground flex min-w-0 items-center font-medium underline-offset-3 hover:underline hover:decoration-dotted"
            >
              <ScrollText>{linkPreset.name}</ScrollText>
              {hasAgreementIssue && (
                <span title={t`Agreement document is missing`}>
                  <AlertTriangle className="text-warning ml-1.5 h-4 w-4 shrink-0" />
                </span>
              )}
            </Link>
          );
        },
      }),
      {
        id: "isDefault",
        accessorKey: "isDefault",
        size: 120,
        minSize: 100,
        maxSize: 150,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Default`} />
        ),
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            {row.original.isDefault ? (
              <>
                <Star className="text-primary h-4 w-4 fill-current" />
                <span className="text-muted-foreground text-sm">
                  <Trans>Default</Trans>
                </span>
              </>
            ) : (
              <span className="text-muted-foreground text-sm">-</span>
            )}
          </div>
        ),
        enableSorting: true,
      },
      createdAtColumn<LinkPreset>({ label: t`Created` }),
      {
        id: "actions",
        meta: { align: "right" },
        size: 120,
        minSize: 100,
        maxSize: 150,
        header: () => (
          <span className="sr-only">
            <Trans>Actions</Trans>
          </span>
        ),
        cell: ({ row }) => {
          const linkPreset = row.original;
          return (
            <div className="flex w-full justify-end gap-1">
              {!linkPreset.isDefault && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  tooltip={t`Set as Default`}
                  onClick={() => handleSetDefault(linkPreset)}
                  disabled={isPending}
                  icon={<Star className="h-4 w-4" />}
                />
              )}
              {linkPreset.isDefault && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  tooltip={t`Remove Default`}
                  onClick={() => handleUnsetDefault(linkPreset)}
                  disabled={isPending}
                  icon={<StarOff className="h-4 w-4" />}
                />
              )}
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                tooltip={t`Edit`}
                onClick={() => {
                  router.push(
                    settingsEditUrl(
                      organizationSlug,
                      "linkpreset",
                      linkPreset.id,
                    ),
                  );
                }}
                icon={<EditIcon className="h-4 w-4" />}
              />
              <Button
                variant="ghost-destructive"
                size="icon"
                className="h-8 w-8"
                tooltip={t`Delete`}
                onClick={() => handleDeleteClick(linkPreset)}
                icon={<Trash2 className="h-4 w-4" />}
              />
            </div>
          );
        },
        enableSorting: false,
        enableHiding: false,
      },
    ],
    [
      organizationSlug,
      isPending,
      agreementIssueIds,
      handleSetDefault,
      handleUnsetDefault,
      handleDeleteClick,
      router,
      t,
    ],
  );
}
