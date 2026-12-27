"use client";

import { useCallback, useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import type { TrMsg } from "@hvelv/shared/lib/i18n/msgTr";
import type { ColumnDef } from "@hvelv/ui/types/dataTable";

import type { Agreement } from "@/features/agreements/hooks/useAgreements";

import { createAgreementNameColumn } from "../agreementColumns";
import { ArchivedRowActionsCell } from "./ArchivedRowActionsCell";

export interface ArchivedColumnsApi {
  organizationSlug: string;
  handleUnarchive: (agreement: Agreement) => void;
  handleDeleteClick: (agreement: Agreement) => void;
}

export function useArchivedColumns(
  api: ArchivedColumnsApi,
): ColumnDef<Agreement>[] {
  const { t, i18n } = useLingui();
  const translate = useCallback<TrMsg>(
    (descriptor) => i18n._(descriptor),
    [i18n],
  );

  return useMemo<ColumnDef<Agreement>[]>(
    () => [
      createAgreementNameColumn({
        organizationSlug: api.organizationSlug,
        showArchivedBadge: "always",
        translate,
      }),
      {
        id: "actions",
        meta: { align: "right" },
        size: 60,
        minSize: 60,
        maxSize: 60,
        header: () => <span className="sr-only">{t`Actions`}</span>,
        cell: ({ row }) => (
          <ArchivedRowActionsCell
            agreement={row.original}
            organizationSlug={api.organizationSlug}
            onUnarchive={api.handleUnarchive}
            onDelete={api.handleDeleteClick}
          />
        ),
        enableSorting: false,
        enableHiding: false,
      },
    ],
    [
      api.organizationSlug,
      api.handleUnarchive,
      api.handleDeleteClick,
      translate,
      t,
    ],
  );
}
