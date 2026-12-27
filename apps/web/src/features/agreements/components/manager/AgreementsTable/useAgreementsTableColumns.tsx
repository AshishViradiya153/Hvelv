"use client";

import { useCallback, useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import type { TrMsg } from "@hvelv/shared/lib/i18n/msgTr";
import type { ColumnDef } from "@hvelv/ui/types/dataTable";

import type { Agreement } from "@/features/agreements/hooks/useAgreements";
import type { AdvancedGate } from "@/features/billing";

import {
  createAgreementNameColumn,
  linksCountColumn,
} from "../agreementColumns";
import { AgreementsRowActionsCell } from "./AgreementsRowActionsCell";

export interface AgreementsTableColumnsApi {
  organizationSlug: string;
  ndaGate: AdvancedGate;
  handleRenameClick: (agreement: Agreement) => void;
  handleArchiveClick: (agreement: Agreement) => void;
  handleReplaceClick: (agreement: Agreement) => void;
  handleUnarchive: (agreement: Agreement) => void;
}

export function useAgreementsTableColumns(
  api: AgreementsTableColumnsApi,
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
        showArchivedBadge: "ifArchived",
        translate,
      }),
      linksCountColumn(translate),
      {
        id: "actions",
        meta: { align: "right" },
        size: 60,
        minSize: 60,
        maxSize: 60,
        header: () => <span className="sr-only">{t`Actions`}</span>,
        cell: ({ row }) => (
          <AgreementsRowActionsCell
            agreement={row.original}
            ndaGate={api.ndaGate}
            onReplace={api.handleReplaceClick}
            onRename={api.handleRenameClick}
            onUnarchive={api.handleUnarchive}
            onArchive={api.handleArchiveClick}
          />
        ),
        enableSorting: false,
        enableHiding: false,
      },
    ],
    [
      api.organizationSlug,
      api.handleRenameClick,
      api.handleUnarchive,
      api.handleArchiveClick,
      api.handleReplaceClick,
      api.ndaGate,
      translate,
      t,
    ],
  );
}
