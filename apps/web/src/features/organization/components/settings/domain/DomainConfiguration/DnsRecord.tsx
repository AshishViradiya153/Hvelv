"use client";

import * as React from "react";
import { useLingui } from "@lingui/react/macro";

import { Check, Copy, Info } from "@hvelv/ui/components/icons";
import { Skeleton } from "@hvelv/ui/components/skeleton";

import { DOMAIN, TTL } from "@/lib/i18n/globalTerms";

import { MarkdownText } from "./MarkdownText";
import type { DnsRecordEntry } from "./types";

interface DnsRecordProps {
  instructions: string;
  records: DnsRecordEntry[];
  warning?: string | undefined;
  copied: string | null;
  onCopy: (text: string, label: string) => void;
  isLoading?: boolean | undefined;
}

export function DnsRecord({
  instructions,
  records,
  warning,
  copied,
  onCopy,
  isLoading = false,
}: DnsRecordProps) {
  const { t } = useLingui();
  const hasTtl = records.some((r) => r.ttl);
  const columnHeaders = hasTtl
    ? [t`Type`, t`Name`, t`Value`, TTL]
    : [t`Type`, t`Name`, t`Value`];
  const defaultTtlWarning = t`If a ${TTL} value of 86400 is not available, choose the highest available value. ${DOMAIN} propagation may take up to 12 hours.`;

  return (
    <div
      className="text-muted-foreground w-full max-w-full overflow-hidden text-left"
      style={{ maxWidth: "100%", boxSizing: "border-box" }}
    >
      {!isLoading && (
        <div className="mt-0 mb-5">
          <MarkdownText text={instructions} />
        </div>
      )}
      <div
        className={`scrollbar-hide bg-muted grid w-full max-w-full items-end gap-x-10 gap-y-1 overflow-x-auto rounded-lg p-4 text-sm ${
          hasTtl
            ? "grid-cols-[repeat(4,max-content)]"
            : "grid-cols-[repeat(3,max-content)]"
        }`}
        style={{ maxWidth: "100%", boxSizing: "border-box" }}
      >
        {columnHeaders.map((header) => (
          <p key={header} className="text-foreground font-medium">
            {header}
          </p>
        ))}

        {isLoading
          ? [0, 1].map((row) => (
              <div key={row} className="contents" aria-busy="true">
                <Skeleton className="h-4 w-10" />
                <Skeleton className="h-4 w-16" />
                <div className="flex items-end gap-1">
                  <Skeleton className="h-4 w-40" />
                  <button
                    type="button"
                    disabled
                    className="bg-accent/50 relative -mb-0.5 cursor-not-allowed rounded-full p-1.5 opacity-50"
                  >
                    <span className="sr-only">{t`Copy`}</span>
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </div>
                {hasTtl && <Skeleton className="h-4 w-10" />}
              </div>
            ))
          : records.map((record, index) => {
              const copyKey = `${record.type}-${record.name}-${record.value}-${index}`;
              return (
                <React.Fragment
                  key={`${record.type}-${record.name}-${record.value}-${record.ttl ?? ""}`}
                >
                  <p className="font-mono">{record.type}</p>
                  <p className="font-mono">{record.name}</p>
                  <p className="flex items-end gap-1 font-mono">
                    {record.value}{" "}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCopy(record.value, copyKey);
                      }}
                      className="group hover:bg-accent active:bg-accent/80 relative -mb-0.5 rounded-full bg-transparent p-1.5 transition-all duration-75"
                    >
                      <span className="sr-only">{t`Copy`}</span>
                      {copied === copyKey ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </p>
                  {hasTtl && <p className="font-mono">{record.ttl}</p>}
                </React.Fragment>
              );
            })}
      </div>
      {!isLoading && (warning || hasTtl) && (
        <div
          className={`bg-primary/10 mt-4 flex w-full max-w-full items-start gap-2 rounded-lg p-3`}
          style={{
            maxWidth: "100%",
            overflow: "hidden",
            boxSizing: "border-box",
          }}
        >
          <Info
            className={`mt-0.5 h-5 w-5 shrink-0 ${warning ? "text-warning" : "text-muted-foreground"}`}
          />
          <div
            className="min-w-0 flex-1 overflow-hidden wrap-break-word"
            style={{
              wordBreak: "break-word",
              overflowWrap: "anywhere",
              maxWidth: "100%",
              width: "100%",
              boxSizing: "border-box",
              display: "block",
            }}
          >
            <MarkdownText text={warning || defaultTtlWarning} />
          </div>
        </div>
      )}
    </div>
  );
}
