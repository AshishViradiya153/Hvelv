"use client";

import { useLingui } from "@lingui/react/macro";

import { useBulkLinks } from "@/features/links/components/hooks/useBulkLinks";
import { getBoolColumnDefaults } from "@/features/links/shared/bulk/bulkCreateLinkMapper.ts";

import { BulkLinksEditor } from "../BulkLinksEditor";

interface BulkLinksReviewStepProps {
  showPasswordNotice: boolean;
  boolDefaults: ReturnType<typeof getBoolColumnDefaults>;
  bulk: ReturnType<typeof useBulkLinks>;
}

export function BulkLinksReviewStep({
  showPasswordNotice,
  boolDefaults,
  bulk,
}: BulkLinksReviewStepProps) {
  const { t } = useLingui();

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      {showPasswordNotice && (
        <p className="bg-muted/50 rounded-md border px-3 py-2 text-xs">
          {t`Passwords are encrypted when links are created; they are not stored in your CSV on our servers.`}
        </p>
      )}
      <BulkLinksEditor
        rows={bulk.visibleRows}
        columns={bulk.columns}
        boolDefaults={boolDefaults}
        summary={bulk.summary}
        showErrorsOnly={bulk.showErrorsOnly}
        onShowErrorsOnlyChange={bulk.setShowErrorsOnly}
        onCellUpdate={bulk.updateCell}
        onAddRows={bulk.addRows}
        onDeleteRows={bulk.deleteRows}
        onDuplicateRow={bulk.duplicateRow}
        rowInvalidation={bulk.rowInvalidation}
      />
    </div>
  );
}
