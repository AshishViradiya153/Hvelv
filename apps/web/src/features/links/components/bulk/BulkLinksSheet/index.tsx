"use client";

import { useLingui } from "@lingui/react/macro";

import {
  ResizableSheetContent,
  Sheet,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@hvelv/ui/components/sheet";

import { UnsavedChangesDialog } from "@/components/common/UnsavedChangesDialog";

import { BulkLinksResults } from "../BulkLinksResults";
import { BulkLinksDefaultsStep } from "./BulkLinksDefaultsStep";
import { BulkLinksReviewStep } from "./BulkLinksReviewStep";
import { BulkLinksStepper } from "./BulkLinksStepper";
import { BulkLinksUploadStep } from "./BulkLinksUploadStep";
import { Footer } from "./Footer";
import {
  useBulkLinksSheet,
  type BulkLinksSheetProps,
} from "./useBulkLinksSheet";

export function BulkLinksSheet({
  isOpen,
  onOpenChange,
  organizationId,
  organizationSlug,
  resourceName,
  documentId,
  dataRoomId,
  groupId,
  documentDownloadOnly = false,
  documentType,
  linkPresets,
  fileRequestMode = false,
}: BulkLinksSheetProps) {
  const { t } = useLingui();
  const sheet = useBulkLinksSheet({
    isOpen,
    onOpenChange,
    organizationId,
    organizationSlug,
    documentId,
    dataRoomId,
    groupId,
    documentDownloadOnly,
    documentType,
    linkPresets,
    fileRequestMode,
  });

  return (
    <>
      <UnsavedChangesDialog
        isOpen={sheet.showCloseDialog}
        onOpenChange={sheet.setShowCloseDialog}
        onDiscard={sheet.discardAndClose}
        onCancel={() => sheet.setShowCloseDialog(false)}
        description={t`You have unsaved changes in the link editor. Discard them and close?`}
      />

      <Sheet open={isOpen} onOpenChange={sheet.handleOpenChange}>
        <ResizableSheetContent
          data-prevent-global-drop="true"
          side="right"
          storageKey="bulk-links-sheet-width"
          defaultWidth={896}
          minWidth={480}
          className="flex w-full flex-col gap-0"
          onInteractOutside={sheet.guardDismiss}
          onEscapeKeyDown={sheet.guardDismiss}
        >
          <SheetHeader className="border-b pb-4">
            <SheetTitle>{sheet.stepTitle}</SheetTitle>
            <SheetDescription>
              {fileRequestMode
                ? t`Bulk create collect links.`
                : t`Bulk create links for ${resourceName}.`}
            </SheetDescription>
            <BulkLinksStepper
              current={sheet.bulk.step}
              onStepClick={(step) => {
                if (step === "review" && sheet.bulk.rows.length === 0) return;
                sheet.bulk.setStep(step);
              }}
            />
          </SheetHeader>

          <div
            className={
              sheet.bulk.step === "review"
                ? "flex min-h-0 flex-1 flex-col overflow-hidden px-4 py-4"
                : "flex-1 overflow-y-auto px-4 py-4"
            }
          >
            {sheet.bulk.step === "defaults" && (
              <BulkLinksDefaultsStep
                hasPresets={sheet.hasPresets}
                presetOptions={sheet.presetOptions}
                presetId={sheet.bulk.presetId}
                onSelectPreset={(value) => void sheet.handleSelectPreset(value)}
                organizationSlug={organizationSlug}
                fileRequestMode={fileRequestMode}
                fileRequestDestination={sheet.fileRequestDestination}
              />
            )}

            {sheet.bulk.step === "upload" && (
              <BulkLinksUploadStep
                fileRequestMode={fileRequestMode}
                resourceName={resourceName}
                documentType={documentType}
                documentDownloadOnly={documentDownloadOnly}
                isDataroom={sheet.isDataroom}
                templateSuffix={sheet.templateSuffix}
                fileInputRef={sheet.fileInputRef}
                onFile={sheet.handleFile}
                onStartEmpty={sheet.handleStartEmpty}
              />
            )}

            {sheet.bulk.step === "review" && (
              <BulkLinksReviewStep
                showPasswordNotice={sheet.showPasswordNotice}
                boolDefaults={sheet.boolDefaults}
                bulk={sheet.bulk}
              />
            )}

            {sheet.bulk.step === "results" && sheet.bulk.results ? (
              <BulkLinksResults
                created={sheet.bulk.results.created}
                failed={sheet.bulk.results.failed}
              />
            ) : null}
          </div>

          <SheetFooter className="border-t pt-4">
            <Footer
              step={sheet.bulk.step}
              fileRequestMode={fileRequestMode}
              isCreating={sheet.isCreating}
              resourceName={resourceName}
              validCount={sheet.validCount}
              confirmLabel={sheet.confirmLabel}
              createdCount={sheet.createdCount}
              results={sheet.bulk.results}
              needsDataRoom={sheet.fileRequestDestination.needsDataRoom}
              onContinue={() => sheet.bulk.setStep("upload")}
              onBackToDefaults={() => sheet.bulk.setStep("defaults")}
              onBackToUpload={() => sheet.bulk.setStep("upload")}
              onCreate={() => void sheet.handleCreate()}
              onCreateMore={sheet.handleCreateMore}
              onDone={sheet.requestClose}
            />
          </SheetFooter>
        </ResizableSheetContent>
      </Sheet>
    </>
  );
}
