"use client";

import { useState, useTransition } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { Button } from "@hvelv/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogSection,
  DialogTitle,
} from "@hvelv/ui/components/dialog";

import { LibraryDocumentPicker, type PickerDoc } from "@/features/documents";
import type { Link } from "@/features/links/hooks/useLinks";
import { retargetLinkDocument } from "@/lib/actions/link";
import {
  invalidateOrgDocs,
  invalidateOrgLinks,
} from "@/lib/query/invalidation";

interface ChangeDocDialogProps {
  link: Link | null;
  organizationSlug: string;
  organizationId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: (() => void) | undefined;
}

export function ChangeDocDialog({
  link,
  organizationSlug,
  organizationId,
  open,
  onOpenChange,
  onSuccess,
}: ChangeDocDialogProps) {
  const { t } = useLingui();
  const [selection, setSelection] = useState<PickerDoc | null>(null);
  const [isPending, startTransition] = useTransition();

  const selectionScopeKey = `${open}|${link?.id ?? ""}`;
  const [prevSelectionScopeKey, setPrevSelectionScopeKey] =
    useState(selectionScopeKey);
  if (selectionScopeKey !== prevSelectionScopeKey) {
    setPrevSelectionScopeKey(selectionScopeKey);
    setSelection(null);
  }

  function handleOpenChange(next: boolean) {
    if (isPending) return;
    onOpenChange(next);
  }

  function handleConfirm() {
    if (!link || !selection) return;
    startTransition(async () => {
      try {
        const result = await retargetLinkDocument({
          linkId: link.id,
          organizationId,
          documentId: selection.documentId,
        });
        if (!result.success) {
          toast.error(result.error || t`Failed to change document`);
          return;
        }
        const docName = result.data.documentName;
        await Promise.all([
          invalidateOrgLinks(organizationSlug).catch((error: unknown) => {
            console.error("Failed to refresh links after retarget:", error);
          }),
          invalidateOrgDocs(organizationSlug).catch((error: unknown) => {
            console.error("Failed to refresh docs after retarget:", error);
          }),
        ]);
        toast.success(
          docName ? t`Link now points to ${docName}` : t`Link document updated`,
        );
        onOpenChange(false);
        setSelection(null);
        onSuccess?.();
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : t`Failed to change document`,
        );
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t`Change document`}</DialogTitle>
          <DialogDescription>{t`The public URL and access settings stay the same. Viewers see the new document on the next open. Past views keep the previous document in history.`}</DialogDescription>
        </DialogHeader>
        <DialogSection className="space-y-3">
          <LibraryDocumentPicker
            organizationSlug={organizationSlug}
            organizationId={organizationId}
            excludeDocumentId={link?.documentId ?? null}
            selected={selection}
            onSelect={setSelection}
            disabled={isPending}
            enabled={open}
          />
        </DialogSection>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            text={t`Cancel`}
            disabled={isPending}
            onClick={() => handleOpenChange(false)}
          />
          <Button
            type="button"
            text={t`Change document`}
            loading={isPending}
            disabled={!selection || isPending}
            onClick={handleConfirm}
          />
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
