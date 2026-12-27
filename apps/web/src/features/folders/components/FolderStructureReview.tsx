"use client";

import { Plural, Trans } from "@lingui/react/macro";

import { DialogSection } from "@hvelv/ui/components/dialog";
import { FileSpreadsheet } from "@hvelv/ui/components/icons";

import { FolderStructureTree } from "@/features/folders/components/FolderStructureTree";
import type { FolderNode } from "@/features/folders/shared/paths/folderStructure.ts";

interface FolderStructureReviewProps {
  fileName?: string | null | undefined;
  folderCount: number;
  sectionCount?: number | undefined;
  maxDepth: number;
  warnings?: string[] | undefined;
  reviewErrors?: string[] | undefined;
  submitError: string | null;
  disabled?: boolean | undefined;
  structure: FolderNode;
  onStructureChange: (structure: FolderNode) => void;
}

export function FolderStructureReview({
  fileName = null,
  folderCount,
  sectionCount = 0,
  maxDepth,
  warnings = [],
  reviewErrors = [],
  submitError,
  disabled = false,
  structure,
  onStructureChange,
}: FolderStructureReviewProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <DialogSection className="shrink-0 space-y-3 overflow-visible pb-2">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {fileName ? (
            <div className="text-muted-foreground flex min-w-0 items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 shrink-0" />
              <span className="truncate">{fileName}</span>
            </div>
          ) : null}
          <div className="flex-1" />
          <p className="text-muted-foreground text-xs">
            {sectionCount > 0 ? (
              <>
                <Plural
                  value={sectionCount}
                  one="# section"
                  other="# sections"
                />
                {", "}
              </>
            ) : null}
            <Plural value={folderCount} one="# folder" other="# folders" />
            {", "}
            <Trans>depth {maxDepth}</Trans>
          </p>
        </div>

        {warnings.length > 0 ? (
          <div className="border-border/60 bg-muted/30 text-muted-foreground rounded-lg border px-3 py-2 text-sm">
            <ul className="list-inside list-disc space-y-1">
              {warnings.slice(0, 5).map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {reviewErrors.length > 0 ? (
          <div
            role="alert"
            className="border-destructive/30 bg-destructive/5 text-destructive rounded-lg border px-3 py-2 text-sm"
          >
            <ul className="list-inside list-disc space-y-1">
              {reviewErrors.slice(0, 5).map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {submitError ? (
          <div
            role="alert"
            className="border-destructive/30 bg-destructive/5 text-destructive rounded-lg border px-3 py-2 text-sm"
          >
            {submitError}
          </div>
        ) : null}
      </DialogSection>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-3">
        <FolderStructureTree
          structure={structure}
          onStructureChange={onStructureChange}
          editable={!disabled}
          className="max-h-none overflow-visible"
        />
      </div>
    </div>
  );
}
