"use client";

import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { buildResultsCsv } from "@hvelv/shared/lib/linkCsvSerialize";
import { Button } from "@hvelv/ui/components/button";
import { Download } from "@hvelv/ui/components/icons";
import { copyToClipboard } from "@hvelv/ui/lib/utils";

import type {
  BulkStep,
  CreatedLink,
  FailedRow,
} from "@/features/links/shared/bulk/bulkCreateLinkMapper.ts";
import { downloadCsvFile } from "@/features/links/shared/bulk/bulkCreateLinkTemplate.ts";

function copyAllUrls(created: CreatedLink[], ok: string, fail: string) {
  if (created.length === 0) return;
  copyToClipboard(
    created.map((link) => link.url).join("\n"),
    () => toast.success(ok),
    () => toast.error(fail),
  );
}

interface BulkLinksSheetFooterProps {
  step: BulkStep;
  fileRequestMode: boolean;
  isCreating: boolean;
  resourceName: string;
  validCount: number;
  confirmLabel: string;
  createdCount: number;
  results: { created: CreatedLink[]; failed: FailedRow[] } | null;
  needsDataRoom: boolean;
  onContinue: () => void;
  onBackToDefaults: () => void;
  onBackToUpload: () => void;
  onCreate: () => void;
  onCreateMore: () => void;
  onDone: () => void;
}

export function Footer({
  step,
  fileRequestMode,
  isCreating,
  resourceName,
  validCount,
  confirmLabel,
  createdCount,
  results,
  needsDataRoom,
  onContinue,
  onBackToDefaults,
  onBackToUpload,
  onCreate,
  onCreateMore,
  onDone,
}: BulkLinksSheetFooterProps) {
  const { t } = useLingui();

  return (
    <>
      {step === "defaults" && (
        <Button
          type="button"
          text={t`Continue`}
          disabled={fileRequestMode && needsDataRoom}
          onClick={onContinue}
        />
      )}
      {step === "upload" && (
        <Button
          type="button"
          variant="outline"
          text={t`Back`}
          onClick={onBackToDefaults}
        />
      )}
      {step === "review" && (
        <>
          <p className="text-muted-foreground mr-auto hidden text-xs sm:block">
            {fileRequestMode
              ? t`Create ${validCount} valid collect link(s) using ${confirmLabel}. Rows with errors are excluded.`
              : t`Create ${validCount} valid link(s) for "${resourceName}" using ${confirmLabel}. Rows with errors are excluded.`}
          </p>
          <Button
            type="button"
            variant="outline"
            text={t`Back`}
            disabled={isCreating}
            onClick={onBackToUpload}
          />
          <Button
            type="button"
            text={
              isCreating
                ? t`Creating…`
                : fileRequestMode
                  ? t`Create collect links`
                  : t`Create links`
            }
            disabled={isCreating || validCount === 0}
            onClick={onCreate}
          />
        </>
      )}
      {step === "results" && results ? (
        <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={createdCount === 0}
              text={t`Copy all URLs`}
              onClick={() =>
                copyAllUrls(
                  results.created,
                  t`Copied to clipboard`,
                  t`Failed to copy`,
                )
              }
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              icon={<Download className="h-4 w-4" />}
              disabled={
                results.created.length === 0 && results.failed.length === 0
              }
              text={t`Download CSV`}
              onClick={() => {
                const csv = buildResultsCsv([
                  ...results.created.map((c) => ({
                    name: c.name,
                    recipient: c.recipient,
                    linkUrl: c.url,
                    linkId: c.id,
                    status: "created",
                  })),
                  // A failure is a result too: the file must not read as if
                  // every row succeeded.
                  ...results.failed.map((f) => ({
                    name: f.name,
                    recipient: f.recipient,
                    linkUrl: "",
                    linkId: "",
                    status: `failed: ${f.error}`,
                  })),
                ]);
                downloadCsvFile(csv, `links-created-${Date.now()}.csv`);
              }}
            />
          </div>
          <div className="flex flex-wrap gap-2 sm:justify-end">
            <Button
              type="button"
              variant="outline"
              size="sm"
              text={t`Create more`}
              onClick={onCreateMore}
            />
            <Button type="button" size="sm" text={t`Done`} onClick={onDone} />
          </div>
        </div>
      ) : null}
    </>
  );
}
