"use client";

import { Plural, useLingui } from "@lingui/react/macro";

import { ConfirmAlertDialog } from "@/components/common/ConfirmAlertDialog";

interface DeleteQuestionDialogsProps {
  deleteQuestionId: string | null;
  onDeleteQuestionIdChange: (id: string | null) => void;
  onDelete: (id: string) => void;
  bulkDeleteQuestionIds?: string[] | null | undefined;
  onBulkDeleteChange?: ((ids: string[] | null) => void) | undefined;
  onBulkDelete?: ((ids: string[]) => void) | undefined;
}

export function DeleteQuestionDialogs({
  deleteQuestionId,
  onDeleteQuestionIdChange,
  onDelete,
  bulkDeleteQuestionIds = null,
  onBulkDeleteChange,
  onBulkDelete,
}: DeleteQuestionDialogsProps) {
  const { t } = useLingui();
  const bulkCount = bulkDeleteQuestionIds?.length ?? 0;
  const showBulkDelete =
    onBulkDelete !== undefined && onBulkDeleteChange !== undefined;

  return (
    <>
      <ConfirmAlertDialog
        open={deleteQuestionId !== null}
        onOpenChange={(open) => {
          if (!open) {
            onDeleteQuestionIdChange(null);
          }
        }}
        title={t`Delete Question`}
        description={t`Are you sure you want to delete this question? This action cannot be undone and will also delete all associated answers.`}
        destructive
        onConfirm={() => {
          if (deleteQuestionId) {
            onDelete(deleteQuestionId);
          }
        }}
      />

      {showBulkDelete ? (
        <ConfirmAlertDialog
          open={bulkDeleteQuestionIds !== null}
          onOpenChange={(open) => {
            if (!open) {
              onBulkDeleteChange(null);
            }
          }}
          title={t`Delete Questions`}
          description={
            <Plural
              value={bulkCount}
              one="Are you sure you want to delete # question? This action cannot be undone and will also delete all associated answers."
              other="Are you sure you want to delete # questions? This action cannot be undone and will also delete all associated answers."
            />
          }
          destructive
          onConfirm={() => {
            if (bulkDeleteQuestionIds && bulkDeleteQuestionIds.length > 0) {
              onBulkDelete(bulkDeleteQuestionIds);
            }
          }}
        />
      ) : null}
    </>
  );
}
