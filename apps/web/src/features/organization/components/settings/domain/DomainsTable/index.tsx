"use client";

import { useCallback, useState } from "react";
import { useLingui } from "@lingui/react/macro";

import { DataTable } from "@hvelv/ui/components/dataTable/tableCore";
import { TableToolbar } from "@hvelv/ui/components/dataTable/toolbar";
import { useDataTable } from "@hvelv/ui/hooks/useDataTable";

import { DomainsTableEmptyState } from "@/components/common/dataTableEmptyStates";
import type { Domain } from "@/features/organization/hooks/org/switcher/useDomains";
import { toggleSetValue } from "@/lib/utils/toggleSetValue";

import { DeleteDomainDialog } from "../DeleteDomainDialog";
import { DomainConfiguration } from "../DomainConfiguration";
import { EditDomainDialog } from "../EditDomainDialog";
import { useDomainColumns } from "./useDomainColumns";
import { useDomainRowActions } from "./useDomainRowActions";

interface DomainsTableProps {
  domains: Domain[];
  pageCount: number;
  organizationSlug: string;
  isArchived: boolean;
  onMutate: () => void;
  isLoading?: boolean | undefined;
}

export function DomainsTable({
  domains,
  pageCount,
  organizationSlug,
  isArchived,
  onMutate,
  isLoading = false,
}: DomainsTableProps) {
  const { t } = useLingui();
  const [editingDomain, setEditingDomain] = useState<Domain | null>(null);
  const [deletingDomain, setDeletingDomain] = useState<Domain | null>(null);
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());

  const { rowActionOptions, setPrimary, archive } = useDomainRowActions({
    onMutate,
  });

  const toggleExpand = useCallback((domainId: string) => {
    setExpandedRows((prev) => {
      return toggleSetValue(prev, domainId);
    });
  }, []);

  const handleRowAction = useCallback(
    (action: string, domain: Domain) => {
      switch (action) {
        case "set-primary":
          void setPrimary(domain);
          break;
        case "edit":
          setEditingDomain(domain);
          break;
        case "archive":
          void archive(domain, !domain.archived);
          break;
        case "delete":
          setDeletingDomain(domain);
          break;
        default:
          break;
      }
    },
    [setPrimary, archive],
  );

  const columns = useDomainColumns({
    expandedRows,
    onToggleExpand: toggleExpand,
    organizationSlug,
    rowActionOptions,
    onSetPrimary: (domain) => handleRowAction("set-primary", domain),
    onArchive: (domain, archived) => void archive(domain, archived),
    onEdit: (domain) => handleRowAction("edit", domain),
    onDelete: (domain) => handleRowAction("delete", domain),
  });

  const { table } = useDataTable({
    data: domains,
    columns,
    pageCount,
    shallow: false,
    initialState: {
      pagination: {
        pageIndex: 0,
        pageSize: 10,
      },
      columnPinning: { start: [], end: ["actions"] },
    },
    queryKeys: {
      page: "domainsPage",
      perPage: "domainsPerPage",
      sort: "domainsSort",
    },
  });

  return (
    <>
      <DataTable
        table={table}
        aria-busy={isLoading || undefined}
        isLoading={isLoading}
        emptyState={
          <DomainsTableEmptyState
            isArchived={isArchived}
            hasActiveFilters={
              table.state.columnFilters.length > 0 ||
              Boolean(table.state.globalFilter)
            }
          />
        }
        enableExpanding
        expandedRows={expandedRows}
        onExpandedRowsChange={setExpandedRows}
        getRowId={(row) => row.id}
        renderExpandedRow={(row) => {
          const domain = row.original;
          return (
            <div key={domain.id}>
              <DomainConfiguration
                domain={domain}
                organizationSlug={organizationSlug}
              />
            </div>
          );
        }}
      >
        <TableToolbar table={table} disabled={isLoading} />
        {isLoading ? (
          <span role="status" className="sr-only">
            {t`Loading domains…`}
          </span>
        ) : null}
      </DataTable>

      {editingDomain && (
        <EditDomainDialog
          key={editingDomain.slug}
          open={!!editingDomain}
          onOpenChange={(open) => !open && setEditingDomain(null)}
          domain={editingDomain}
          onSuccess={() => {
            setEditingDomain(null);
            onMutate();
          }}
        />
      )}

      {deletingDomain && (
        <DeleteDomainDialog
          open={!!deletingDomain}
          onOpenChange={(open) => !open && setDeletingDomain(null)}
          domain={deletingDomain}
          onSuccess={() => {
            setDeletingDomain(null);
            onMutate();
          }}
        />
      )}
    </>
  );
}
