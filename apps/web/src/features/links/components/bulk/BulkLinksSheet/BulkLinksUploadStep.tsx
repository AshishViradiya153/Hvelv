"use client";

import type { RefObject } from "react";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { Download, Upload } from "@hvelv/ui/components/icons";

import {
  buildTemplateFilename,
  downloadCsvFile,
  linkTemplateCsv,
} from "@/features/links/shared/bulk/bulkCreateLinkTemplate.ts";
import { MAX_BULK_LINK_ROWS } from "@/features/links/shared/bulk/bulkCsvImport.ts";

interface BulkLinksUploadStepProps {
  fileRequestMode: boolean;
  resourceName: string;
  documentType?: string | null | undefined;
  documentDownloadOnly?: boolean | undefined;
  isDataroom: boolean;
  templateSuffix: string;
  fileInputRef: RefObject<HTMLInputElement | null>;
  onFile: (file: File) => void;
  onStartEmpty: () => void;
}

export function BulkLinksUploadStep({
  fileRequestMode,
  resourceName,
  documentType,
  documentDownloadOnly,
  isDataroom,
  templateSuffix,
  fileInputRef,
  onFile,
  onStartEmpty,
}: BulkLinksUploadStepProps) {
  const { t } = useLingui();

  return (
    <div className="flex flex-col gap-4">
      <p className="text-muted-foreground text-sm">
        {fileRequestMode
          ? t`Download the ${templateSuffix} template - it includes example rows for each column. Empty cells inherit your preset or default settings.`
          : t`Download the ${templateSuffix} template - it includes example rows for each column. Empty cells inherit your preset or default settings. Use true or false for toggles, YYYY-MM-DD for expiry, and comma-separated emails.`}
      </p>
      {!fileRequestMode ? (
        <p className="text-muted-foreground text-sm">
          {t`Need to email recipients too? Use Send invite on an existing link instead.`}
        </p>
      ) : null}
      <div
        className="border-muted-foreground/25 hover:border-muted-foreground/50 flex cursor-pointer flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed px-6 py-12 transition-colors"
        role="button"
        tabIndex={0}
        aria-label={t`Upload CSV`}
        onClick={() => fileInputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " " || e.key === "Spacebar") {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        onDragOver={(e) => e.preventDefault()}
        data-prevent-global-drop="true"
        onDrop={(e) => {
          e.preventDefault();
          const file = e.dataTransfer.files[0];
          if (file) void onFile(file);
        }}
      >
        <Upload className="text-muted-foreground h-8 w-8" />
        <p className="text-sm font-medium">
          {t`Drop CSV here or click to upload`}
        </p>
        <p className="text-muted-foreground text-xs">
          {t`Max 5 MB · up to ${MAX_BULK_LINK_ROWS} rows`}
        </p>
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void onFile(file);
            e.target.value = "";
          }}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          icon={<Download className="h-4 w-4" />}
          text={t`Download template`}
          onClick={() => {
            const csv = linkTemplateCsv({
              isDataroom,
              documentType,
              documentDownloadOnly,
              fileRequestMode,
            });
            downloadCsvFile(
              csv,
              buildTemplateFilename(resourceName, {
                documentType,
                documentDownloadOnly,
                isDataroom,
                fileRequestMode,
              }),
            );
          }}
        />
        <Button
          type="button"
          variant="ghost"
          size="sm"
          text={t`Or start manually`}
          onClick={onStartEmpty}
        />
      </div>
      <p className="text-muted-foreground text-xs">
        {t`Adds a single empty row. Use Add row in the editor when you need more.`}
      </p>
    </div>
  );
}
