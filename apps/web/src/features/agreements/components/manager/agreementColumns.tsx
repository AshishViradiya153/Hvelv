"use client";

import { msg } from "@lingui/core/macro";

import type { TrMsg } from "@hvelv/shared/lib/i18n/msgTr";
import { Badge } from "@hvelv/ui/components/badge";
import { TableColumnHeader } from "@hvelv/ui/components/dataTable/columnHeader";
import type { ColumnDef } from "@hvelv/ui/types/dataTable";

import { HoverPrefetchLink as Link } from "@/components/common/HoverPrefetchLink";
import type { Agreement } from "@/features/agreements/hooks/useAgreements";
import { DocumentTypeIcon } from "@/features/documents";

const messages = {
  name: msg`Name`,
  filterByName: msg`Filter by name...`,
  archived: msg`Archived`,
  links: msg`Links`,
} as const;

interface AgreementNameColumnOptions {
  organizationSlug: string;
  showArchivedBadge: "ifArchived" | "always";
  translate: TrMsg;
}

export function createAgreementNameColumn({
  organizationSlug,
  showArchivedBadge,
  translate,
}: AgreementNameColumnOptions): ColumnDef<Agreement> {
  return {
    id: "name",
    accessorKey: "name",
    size: 500,
    minSize: 300,
    maxSize: 9999,
    header: ({ column }) => (
      <TableColumnHeader column={column} label={translate(messages.name)} />
    ),
    cell: ({ row }) => {
      const agreement = row.original;
      const document = agreement.document;
      const documentId = document?.id;
      const name = agreement.name;
      const type = document?.type;
      const contentType = document?.contentType;

      const showBadge = showArchivedBadge === "always" || agreement.isArchived;

      return (
        <div className="flex items-center gap-2">
          {documentId ? (
            <Link
              href={`/organization/${organizationSlug}/${documentId}`}
              className="group flex min-w-0 items-center gap-2 underline-offset-3 hover:underline hover:decoration-dotted"
            >
              <DocumentTypeIcon
                value={contentType ?? type}
                className=""
                size={20}
              />
              <span className="truncate">{name}</span>
            </Link>
          ) : (
            <div className="flex min-w-0 items-center gap-2">
              <DocumentTypeIcon
                value={contentType ?? type}
                className=""
                size={20}
              />
              <span className="truncate">{name}</span>
            </div>
          )}
          {showBadge && (
            <Badge variant="outline" className="ml-2">
              {translate(messages.archived)}
            </Badge>
          )}
        </div>
      );
    },
    enableColumnFilter: true,
    enableSorting: true,
    meta: {
      label: translate(messages.name),
      variant: "text" as const,
      placeholder: translate(messages.filterByName),
    },
  };
}

export function linksCountColumn(translate: TrMsg): ColumnDef<Agreement> {
  return {
    id: "linksCount",
    size: 120,
    minSize: 90,
    maxSize: 160,
    header: ({ column }) => (
      <TableColumnHeader column={column} label={translate(messages.links)} />
    ),
    cell: ({ row }) => {
      const count = row.original._count.links;
      return (
        <div className="text-muted-foreground flex items-center justify-start">
          {count}
        </div>
      );
    },
    enableColumnFilter: false,
    enableSorting: false,
    meta: {
      label: translate(messages.links),
      variant: "number" as const,
      align: "center",
    },
  };
}
