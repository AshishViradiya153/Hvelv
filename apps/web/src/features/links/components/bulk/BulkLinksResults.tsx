"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { Button } from "@hvelv/ui/components/button";
import { Check, CheckCircle2, Copy, XCircle } from "@hvelv/ui/components/icons";
import { cn, copyToClipboard } from "@hvelv/ui/lib/utils";

import type {
  CreatedLink,
  FailedRow,
} from "@/features/links/shared/bulk/bulkCreateLinkMapper.ts";

interface BulkLinksResultsProps {
  created: CreatedLink[];
  failed: FailedRow[];
}

export function BulkLinksResults({ created, failed }: BulkLinksResultsProps) {
  const { t } = useLingui();
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copiedResetRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const allOk = failed.length === 0;
  const createdCount = created.length;
  const failedCount = failed.length;

  useEffect(() => {
    return () => {
      if (copiedResetRef.current) clearTimeout(copiedResetRef.current);
    };
  }, []);

  const copyOne = useCallback(
    (link: CreatedLink) => {
      copyToClipboard(
        link.url,
        () => {
          setCopiedId(link.id);
          if (copiedResetRef.current) clearTimeout(copiedResetRef.current);
          copiedResetRef.current = setTimeout(() => setCopiedId(null), 2000);
        },
        () => toast.error(t`Failed to copy link`),
      );
    },
    [t],
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col items-center gap-2 py-2 text-center">
        <div
          className={cn(
            "flex h-11 w-11 items-center justify-center rounded-full",
            allOk ? "bg-success/10" : "bg-muted",
          )}
        >
          {allOk ? (
            <CheckCircle2 className="text-success h-5 w-5" aria-hidden />
          ) : (
            <XCircle className="text-muted-foreground h-5 w-5" aria-hidden />
          )}
        </div>
        <p className="text-foreground text-sm font-medium">
          {allOk
            ? t`${createdCount} links created`
            : t`${createdCount} created · ${failedCount} failed`}
        </p>
        <p className="text-muted-foreground max-w-sm text-xs">
          {allOk
            ? t`Copy links below or download a CSV for your records.`
            : t`Successful links are listed below. Review failed rows and try again.`}
        </p>
      </div>

      {created.length > 0 ? (
        <div className="max-h-72 overflow-hidden overflow-y-auto rounded-lg border">
          <ul className="divide-y text-sm">
            {created.map((link) => {
              const copied = copiedId === link.id;
              return (
                <li
                  key={link.id}
                  className="flex items-start gap-2 px-3 py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{link.name}</p>
                    <p className="text-muted-foreground truncate text-xs">
                      {link.url}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    aria-label={copied ? t`Copied` : t`Copy link`}
                    tooltip={copied ? t`Copied` : t`Copy link`}
                    icon={
                      copied ? (
                        <Check className="size-3.5" />
                      ) : (
                        <Copy className="size-3.5" />
                      )
                    }
                    onClick={() => copyOne(link)}
                  />
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      {failed.length > 0 ? (
        <div className="border-destructive/20 overflow-hidden rounded-lg border">
          <p className="bg-destructive/5 text-destructive border-destructive/20 border-b px-3 py-2 text-xs font-medium">
            {t`Failed rows`}
          </p>
          <ul className="divide-destructive/10 divide-y text-sm">
            {failed.map((row) => {
              const rowNumber = row.rowIndex + 1;
              const rowError = row.error;

              return (
                <li
                  key={row.rowIndex}
                  className="text-destructive px-3 py-2 text-xs"
                >
                  {t`Row ${rowNumber}`}: {rowError}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
