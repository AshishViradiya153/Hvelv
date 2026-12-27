"use client";

import { Trans } from "@lingui/react/macro";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@hvelv/ui/components/dialog";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@hvelv/ui/components/tabs";
import { cn } from "@hvelv/ui/lib/utils";

import { UpgradeDialogSlot } from "@/features/billing";
import type { ContentFilter } from "@/lib/constants";

import { ImportFolderTab } from "../ImportFolderTab";
import { BulkFoldersForm } from "./BulkFoldersForm";
import { SingleFolderForm } from "./SingleFolderForm";
import { useCreateFolderDialog } from "./useCreateFolderDialog";
import { useCreateFolderSubmit } from "./useCreateFolderSubmit";

interface CreateFolderDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?:
    | ((data?: { id: string; name: string; parentId: string | null }) => void)
    | undefined;
  organizationSlug: string;
  parentFolderId?: string | null | undefined;
  activeFilter?: ContentFilter | undefined;
  dataRoomId?: string | undefined;
  space?: "library" | "personal" | undefined;
  intoSectionId?: string | null | undefined;
}

export const CreateFolderDialog = ({
  isOpen,
  onClose,
  onSuccess,
  organizationSlug,
  parentFolderId = null,
  activeFilter = "organization",
  dataRoomId,
  space = "library",
  intoSectionId,
}: CreateFolderDialogProps) => {
  const {
    singleForm,
    bulkForm,
    parseFolderNames,
    activeTagId,
    organizationId,
    duplicateFolderNames,
    validFolderCount,
    orgLimit,
    dataReady,
    atCapacity,
    recPlanKey,
    showImportTab,
    activeTab,
    isWideTab,
    handleSuccessWithMutate,
    handleClose,
    handleTabChange,
  } = useCreateFolderDialog({
    isOpen,
    onClose,
    onSuccess,
    organizationSlug,
    dataRoomId,
    space,
  });

  const { isPending, handleSingleSubmit, handleBulkSubmit } =
    useCreateFolderSubmit({
      onClose,
      organizationSlug,
      organizationId,
      parentFolderId,
      activeFilter,
      dataRoomId,
      space,
      activeTagId,
      orgLimit,
      dataReady,
      singleForm,
      bulkForm,
      parseFolderNames,
      handleSuccessWithMutate,
      intoSectionId,
    });

  if (isOpen && dataReady && atCapacity) {
    return (
      <UpgradeDialogSlot
        open
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
        organizationSlug={organizationSlug}
        recPlanKey={recPlanKey}
        resource="folders"
      />
    );
  }

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(next) => {
        if (!next) handleClose();
      }}
    >
      <DialogContent
        size={isWideTab ? "xlarge" : undefined}
        className={
          isWideTab
            ? "flex max-h-[min(90dvh,42rem)] flex-col overflow-hidden p-0"
            : "sm:max-w-md"
        }
      >
        <DialogHeader className={isWideTab ? "shrink-0" : undefined}>
          <DialogTitle>
            {activeTab === "import" ? (
              <Trans>Import Folder Structure</Trans>
            ) : (
              <Trans>Create Folder</Trans>
            )}
          </DialogTitle>
          <DialogDescription>
            {activeTab === "import" ? (
              <Trans>
                Upload an Excel or CSV index to create sections and nested
                folders in one step.
              </Trans>
            ) : (
              <Trans>Create a single folder or multiple folders at once</Trans>
            )}
          </DialogDescription>
        </DialogHeader>

        <Tabs
          value={activeTab}
          onValueChange={handleTabChange}
          className={cn("gap-0 pt-2", {
            "flex flex-col overflow-hidden": isWideTab,
          })}
        >
          <TabsList className="mx-6 shrink-0">
            <TabsTrigger value="single" className="min-w-18">
              <Trans>Single</Trans>
            </TabsTrigger>
            <TabsTrigger value="bulk" className="min-w-18">
              <Trans>Multiple</Trans>
            </TabsTrigger>
            {showImportTab ? (
              <TabsTrigger value="import" className="min-w-18">
                <Trans>Import</Trans>
              </TabsTrigger>
            ) : null}
          </TabsList>

          <TabsContent value="single">
            <SingleFolderForm
              form={singleForm}
              isPending={isPending}
              submitDisabled={orgLimit && !dataReady}
              onCancel={handleClose}
              onSubmit={handleSingleSubmit}
            />
          </TabsContent>

          <TabsContent value="bulk">
            <BulkFoldersForm
              form={bulkForm}
              isPending={isPending}
              duplicateFolderNames={duplicateFolderNames}
              validFolderCount={validFolderCount}
              onCancel={handleClose}
              onSubmit={handleBulkSubmit}
            />
          </TabsContent>

          {showImportTab ? (
            <TabsContent
              value="import"
              className="mt-0 flex flex-col overflow-hidden data-[state=inactive]:hidden"
            >
              {activeTab === "import" ? (
                <ImportFolderTab
                  key={isOpen ? "import-session-open" : "import-session-closed"}
                  organizationSlug={organizationSlug}
                  parentFolderId={parentFolderId}
                  activeFilter={activeFilter}
                  dataRoomId={dataRoomId}
                  intoSectionId={intoSectionId}
                  space={space}
                  onClose={handleClose}
                  onSuccess={() => handleSuccessWithMutate()}
                />
              ) : null}
            </TabsContent>
          ) : null}
        </Tabs>
      </DialogContent>
    </Dialog>
  );
};
