"use client";

import type { RefObject } from "react";
import { Plural, Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { DialogSection } from "@hvelv/ui/components/dialog";
import { Download, FileSpreadsheet, Upload } from "@hvelv/ui/components/icons";
import { Spinner } from "@hvelv/ui/components/spinner";
import { cn } from "@hvelv/ui/lib/utils";

interface TagImportUploadZoneProps {
  inputRef: RefObject<HTMLInputElement | null>;
  parsing: boolean;
  dragging: boolean;
  fileName: string | null;
  errors: string[];
  maxTags: number;
  onDraggingChange: (dragging: boolean) => void;
  onFile: (file: File | undefined | null) => void;
  onDownloadTemplate: () => void;
}

export function TagImportUploadZone({
  inputRef,
  parsing,
  dragging,
  fileName,
  errors,
  maxTags,
  onDraggingChange,
  onFile,
  onDownloadTemplate,
}: TagImportUploadZoneProps) {
  const { t } = useLingui();

  return (
    <div>
      <DialogSection className="space-y-4">
        <div
          className={cn(
            "border-muted-foreground/25 flex cursor-pointer flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed px-6 py-10 transition-colors",
            dragging && "border-primary bg-primary/5",
            parsing && "pointer-events-none opacity-70",
          )}
          role="button"
          tabIndex={parsing ? -1 : 0}
          aria-label={t`Upload spreadsheet`}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (parsing) return;
            if (e.key === "Enter" || e.key === " " || e.key === "Spacebar") {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragEnter={(e) => {
            e.preventDefault();
            onDraggingChange(true);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            onDraggingChange(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            onDraggingChange(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            onDraggingChange(false);
            onFile(e.dataTransfer.files[0]);
          }}
        >
          {parsing ? (
            <Spinner className="text-primary h-8 w-8" />
          ) : (
            <Upload className="text-muted-foreground h-8 w-8" />
          )}
          <div className="space-y-1 text-center">
            <p className="text-sm font-medium">
              {parsing ? (
                <Trans>Reading spreadsheet...</Trans>
              ) : (
                <Trans>Drop Excel or CSV here or click to upload</Trans>
              )}
            </p>
            <p className="text-muted-foreground text-xs">
              <Trans>
                .xlsx, .xls, or .csv, max 5 MB, up to {maxTags} tags
              </Trans>
            </p>
          </div>
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
            className="hidden"
            onChange={(e) => {
              onFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Button
            type="button"
            variant="link"
            size="sm"
            className="h-auto p-0"
            disabled={parsing}
            icon={<Download className="h-3.5 w-3.5" />}
            text={t`Download template`}
            onClick={onDownloadTemplate}
          />
          <p className="text-muted-foreground text-xs">
            <Trans>
              Template uses Tag Name and an optional Color (color name or hex
              code).
            </Trans>
          </p>
        </div>

        {fileName && errors.length > 0 ? (
          <div className="border-destructive/30 bg-destructive/5 space-y-2 rounded-lg border px-3 py-2">
            <div className="flex items-center gap-2 text-sm font-medium">
              <FileSpreadsheet className="h-4 w-4 shrink-0" />
              <span className="truncate">{fileName}</span>
            </div>
            <ul className="text-destructive list-inside list-disc space-y-1 text-sm">
              {errors.slice(0, 8).map((error, index) => (
                <li key={`${index}-${error}`}>{error}</li>
              ))}
            </ul>
            {errors.length > 8 ? (
              <p className="text-destructive text-xs">
                <Plural
                  value={errors.length - 8}
                  one="and # more issue"
                  other="and # more issues"
                />
              </p>
            ) : null}
          </div>
        ) : null}
      </DialogSection>
    </div>
  );
}
