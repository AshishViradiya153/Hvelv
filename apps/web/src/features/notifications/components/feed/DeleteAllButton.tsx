"use client";

import { useState } from "react";
import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";

import { ConfirmAlertDialog } from "@/components/common/ConfirmAlertDialog";

import { categoryLabelText } from "../../categories";
import type { NotificationItemCategory } from "../../hooks/useNotifications";

interface DeleteAllButtonProps {
  canDelete: boolean;
  onDelete: () => void;
  disabled?: boolean | undefined;
  /** Active category chips: the bulk delete only touches these. */
  categories?: NotificationItemCategory[] | undefined;
}

/** Shared destructive action for bell and full page. */
export function DeleteAllButton({
  canDelete,
  onDelete,
  disabled = false,
  categories = [],
}: DeleteAllButtonProps) {
  const { t } = useLingui();
  const [confirming, setConfirming] = useState(false);
  if (!canDelete) return null;
  // Name the narrowed scope so the destructive copy never over-promises.
  const categoryNames = categories
    .map((category) => t(categoryLabelText(category)))
    .join(", ");
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="h-7 px-2 text-xs"
        onClick={() => setConfirming(true)}
        disabled={disabled}
        text={<Trans>Delete all</Trans>}
      />
      <ConfirmAlertDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={<Trans>Delete all notifications?</Trans>}
        description={
          categories.length > 0 ? (
            <Trans>
              Every notification in {categoryNames} is permanently deleted. This
              can&apos;t be undone.
            </Trans>
          ) : (
            <Trans>
              Every notification is permanently deleted. This can&apos;t be
              undone.
            </Trans>
          )
        }
        confirmLabel={<Trans>Delete all</Trans>}
        destructive
        onConfirm={() => {
          onDelete();
          setConfirming(false);
        }}
      />
    </>
  );
}
