"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import { Badge } from "@hvelv/ui/components/badge";
import { TableColumnHeader } from "@hvelv/ui/components/dataTable/columnHeader";
import { ExternalLink, Globe, Star } from "@hvelv/ui/components/icons";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@hvelv/ui/components/tooltip";
import type { ColumnDef } from "@hvelv/ui/types/dataTable";

import { FormattedDateTime } from "@/components/common/FormattedDateTime";
import { type DropdownOption } from "@/components/common/forms/DropdownSelect";
import { RowActionsMenu } from "@/components/common/forms/RowActionsMenu";
import type { Domain } from "@/features/organization/hooks/org/switcher/useDomains";
import { DOMAIN, DOMAINS } from "@/lib/i18n/globalTerms";

import { DomainExpandButton } from "../DomainExpandButton";
import { DomainRefreshButton } from "../DomainRefreshButton";
import { DomainStatusCell } from "../DomainStatusCell";

interface DomainColumnsOptions {
  expandedRows: Set<string>;
  onToggleExpand: (domainId: string) => void;
  organizationSlug: string;
  rowActionOptions: (domain: Domain) => DropdownOption[];
  onSetPrimary: (domain: Domain) => void;
  onArchive: (domain: Domain, archived: boolean) => void;
  onEdit: (domain: Domain) => void;
  onDelete: (domain: Domain) => void;
}

export function useDomainColumns({
  expandedRows,
  onToggleExpand,
  organizationSlug,
  rowActionOptions,
  onSetPrimary,
  onArchive,
  onEdit,
  onDelete,
}: DomainColumnsOptions) {
  const { t } = useLingui();

  return useMemo<ColumnDef<Domain>[]>(
    () => [
      {
        id: "slug",
        accessorKey: "slug",
        size: 300,
        minSize: 200,
        maxSize: 500,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={DOMAIN} />
        ),
        cell: ({ row }) => {
          const domain = row.original;
          return (
            <div className="flex items-center gap-3">
              <Globe className="text-muted-foreground h-5 w-5 shrink-0" />
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <a
                    href={`https://${domain.slug}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-foreground flex items-center gap-1.5 font-medium underline-offset-3 transition-all hover:underline hover:decoration-dotted"
                  >
                    <span>{domain.slug}</span>
                    <ExternalLink className="text-muted-foreground hover:text-foreground h-3.5 w-3.5 transition-colors" />
                  </a>
                  {domain.primary && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Badge
                          variant="default"
                          size="xs"
                          className="cursor-help p-0.5"
                        >
                          <Star className="h-3 w-3" fill="currentColor" />
                        </Badge>
                      </TooltipTrigger>
                      <TooltipContent>
                        <p>{t`Primary`}</p>
                      </TooltipContent>
                    </Tooltip>
                  )}
                  <Badge
                    variant={domain.verified ? "success" : "warning"}
                    size="xs"
                  >
                    {domain.verified ? t`Verified` : t`Pending`}
                  </Badge>
                </div>
              </div>
            </div>
          );
        },
        enableColumnFilter: true,
        meta: {
          label: DOMAIN,
          variant: "text" as const,
          placeholder: t`Search ${DOMAINS}...`,
        },
      },
      {
        id: "links",
        meta: { align: "center" },
        accessorKey: "_count.links",
        size: 100,
        minSize: 80,
        maxSize: 150,
        enableSorting: false,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Links`} />
        ),
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground">
              {row.original._count?.links ?? 0}
            </span>
          </div>
        ),
      },
      {
        id: "verified",
        accessorKey: "verified",
        size: 120,
        minSize: 100,
        maxSize: 150,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Status`} />
        ),
        cell: ({ row }) => {
          const domain = row.original;
          return (
            <div className="flex items-center">
              <DomainStatusCell
                domain={domain}
                organizationSlug={organizationSlug}
                onToggle={() => onToggleExpand(domain.id)}
              />
            </div>
          );
        },
        enableColumnFilter: true,
        meta: {
          label: t`Status`,
          variant: "select" as const,
          align: "center",
          options: [
            { label: t`Verified`, value: "true" },
            { label: t`Pending`, value: "false" },
          ],
        },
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
      },
      {
        id: "actions",
        meta: { align: "right" },
        size: 60,
        minSize: 60,
        maxSize: 60,
        header: () => <span className="sr-only">{t`Actions`}</span>,
        cell: ({ row }) => {
          const domain = row.original;
          const isExpanded = expandedRows.has(domain.id);
          return (
            <div className="flex w-full justify-end gap-1">
              <DomainExpandButton
                domain={domain}
                organizationSlug={organizationSlug}
                isExpanded={isExpanded}
                onToggle={() => onToggleExpand(domain.id)}
              />
              <DomainRefreshButton
                domain={domain}
                organizationSlug={organizationSlug}
              />
              <RowActionsMenu
                menuLabel={null}
                stopPropagation={false}
                triggerClassName="h-8 w-8 shrink-0 border-0 p-0 shadow-none"
                options={rowActionOptions(domain)}
                onAction={(action) => {
                  if (!action) return;
                  switch (action) {
                    case "set-primary":
                      onSetPrimary(domain);
                      break;
                    case "edit":
                      onEdit(domain);
                      break;
                    case "archive":
                      onArchive(domain, !domain.archived);
                      break;
                    case "delete":
                      onDelete(domain);
                      break;
                    default:
                      break;
                  }
                }}
              />
            </div>
          );
        },
        enableSorting: false,
        enableHiding: false,
      },
    ],
    [
      expandedRows,
      onToggleExpand,
      organizationSlug,
      rowActionOptions,
      onSetPrimary,
      onArchive,
      onEdit,
      onDelete,
      t,
    ],
  );
}
