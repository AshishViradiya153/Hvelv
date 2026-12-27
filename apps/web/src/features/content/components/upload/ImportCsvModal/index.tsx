"use client";

import { Trans } from "@lingui/react/macro";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@hvelv/ui/components/dialog";

import { ImportFolderTab } from "@/features/folders";

import type { ImportCsv } from "./useImportCsv";

interface ImportCsvModalProps {
  csv: ImportCsv;
}

export function ImportCsvModal({ csv }: ImportCsvModalProps) {
  const {
    isOpen,
    closeModal,
    organizationSlug,
    dataRoomId,
    activeFilter,
    parentFolderId,
    space,
    onSuccess,
  } = csv;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && closeModal()}>
      <DialogContent
        size="xlarge"
        className="flex max-h-[min(90dvh,42rem)] flex-col overflow-hidden p-0"
      >
        <DialogHeader>
          <DialogTitle>
            <Trans>Import Folder Structure</Trans>
          </DialogTitle>
          <DialogDescription>
            <Trans>
              Upload an Excel or CSV index to create sections and nested folders
              in one step.
            </Trans>
          </DialogDescription>
        </DialogHeader>
        <ImportFolderTab
          key={isOpen ? "import-csv-open" : "import-csv-closed"}
          organizationSlug={organizationSlug}
          parentFolderId={parentFolderId ?? null}
          activeFilter={activeFilter}
          dataRoomId={dataRoomId ?? undefined}
          space={space}
          onClose={closeModal}
          onSuccess={onSuccess}
        />
      </DialogContent>
    </Dialog>
  );
}
