"use client";

import { useLingui } from "@lingui/react/macro";

import {
  ResizableSheetContent,
  Sheet,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@hvelv/ui/components/sheet";

import { SheetBody } from "@/components/common/SheetLayout";
import { UnsavedChangesDialog } from "@/components/common/UnsavedChangesDialog";
import { LinkPermissionsSidebar } from "@/features/links/components/dialogs/LinkPermissionsSidebar";

interface LinkPermissionsSheetProps {
  isOpen: boolean;
  showCloseDialog: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseDialogOpenChange: (open: boolean) => void;
  onDiscard: () => void;
  onCancelCloseDialog: () => void;
  guardDismiss: (e: { preventDefault: () => void }) => void;
  linkId: string;
  dataRoomId: string;
  organizationSlug: string;
  organizationId: string;
  onPendingChangesChange: (pending: boolean) => void;
  onSaved: () => void;
}

export function LinkPermissionsSheet({
  isOpen,
  showCloseDialog,
  onOpenChange,
  onCloseDialogOpenChange,
  onDiscard,
  onCancelCloseDialog,
  guardDismiss,
  linkId,
  dataRoomId,
  organizationSlug,
  organizationId,
  onPendingChangesChange,
  onSaved,
}: LinkPermissionsSheetProps) {
  const { t } = useLingui();
  return (
    <>
      <UnsavedChangesDialog
        isOpen={showCloseDialog}
        onOpenChange={onCloseDialogOpenChange}
        onDiscard={onDiscard}
        onCancel={onCancelCloseDialog}
        description={t`You have unsaved changes in the permissions. Are you sure you want to discard these changes and close the permissions sidebar?`}
      />
      <Sheet open={isOpen} onOpenChange={onOpenChange}>
        <ResizableSheetContent
          side="right"
          storageKey="link-permissions-sheet-width"
          defaultWidth={720}
          minWidth={420}
          className="flex w-full flex-col gap-0"
          onInteractOutside={guardDismiss}
          onEscapeKeyDown={guardDismiss}
        >
          <SheetHeader>
            <SheetTitle>{t`Link permissions`}</SheetTitle>
            <SheetDescription>
              {t`Set view and download permissions for folders and documents in this link. Default view is enabled for all folders and documents.`}
            </SheetDescription>
          </SheetHeader>
          <SheetBody>
            <LinkPermissionsSidebar
              linkId={linkId}
              dataRoomId={dataRoomId}
              organizationSlug={organizationSlug}
              organizationId={organizationId}
              onPendingChangesChange={onPendingChangesChange}
              onSaved={onSaved}
            />
          </SheetBody>
        </ResizableSheetContent>
      </Sheet>
    </>
  );
}
