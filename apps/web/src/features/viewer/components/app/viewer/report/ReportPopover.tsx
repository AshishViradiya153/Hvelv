"use client";

import { useId, useState, useTransition } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { Button } from "@hvelv/ui/components/button";
import {
  Command,
  CommandItem,
  CommandList,
} from "@hvelv/ui/components/command";
import { Check, X } from "@hvelv/ui/components/icons";
import { Label } from "@hvelv/ui/components/label";
import { PopoverContent } from "@hvelv/ui/components/popover";
import { TextareaAutosize } from "@hvelv/ui/components/textareaAutosize";
import { cn } from "@hvelv/ui/lib/utils";

import type { ViewerSession } from "@/features/viewer/components/app/chrome/shell/boot/ViewerSessionContext";
import {
  VIEWER_REPORT_MESSAGE_MAX,
  VIEWER_REPORT_REASONS,
  type ViewerReportReason,
} from "@/features/viewer/shared/report/reportSchema";
import { readRestErrorBody } from "@/lib/api/clientErrors";
import { analyticsProofFor } from "@/lib/tracking/analyticsProofStore";

interface ReportPopoverProps {
  session: ViewerSession;
  onClose: () => void;
}

export function ReportPopover({ session, onClose }: ReportPopoverProps) {
  const { t } = useLingui();
  const id = useId();
  const [reason, setReason] = useState<ViewerReportReason | "">("");
  const [message, setMessage] = useState("");
  const [isPending, startTransition] = useTransition();

  const reasonLabels: Record<ViewerReportReason, string> = {
    unauthorized: t`I shouldn't have access to this content`,
    privacy: t`Privacy violation or personal data exposure`,
    copyright: t`Intellectual property infringement`,
    misleading: t`Misleading or fraudulent information`,
    malware: t`Malware, phishing, or scams`,
    illegal: t`Illegal or regulated activity`,
    other: t`Other`,
  };

  const canSubmit =
    reason !== "" && (reason !== "other" || message.trim().length > 0);

  const submit = () => {
    if (!reason || !canSubmit) return;

    startTransition(async () => {
      try {
        const response = await fetch(
          `/api/view/${encodeURIComponent(session.linkId)}/report`,
          {
            method: "POST",
            headers: { "content-type": "application/json" },
            signal: AbortSignal.timeout(15_000),
            body: JSON.stringify({
              reason,
              ...(reason === "other" && { message: message.trim() }),
              ...(session.viewId && {
                viewId: session.viewId,
                ...(analyticsProofFor(session.viewId) && {
                  proof: analyticsProofFor(session.viewId),
                }),
              }),
              ...(typeof window !== "undefined" && {
                pagePath: window.location.pathname,
              }),
            }),
          },
        );

        if (!response.ok) {
          const body: unknown = await response.json().catch(() => null);
          throw new Error(
            readRestErrorBody(
              body,
              response.status,
              t`The report could not be sent.`,
            ).message,
          );
        }

        toast.success(t`Report sent`, {
          description: t`Thank you. Our team will review it.`,
        });
        onClose();
      } catch (error) {
        const isTimeout =
          error instanceof DOMException && error.name === "TimeoutError";
        toast.error(
          isTimeout
            ? t`The report timed out. Please try again.`
            : error instanceof Error
              ? error.message
              : t`The report could not be sent.`,
        );
      }
    });
  };

  return (
    <PopoverContent
      align="end"
      sideOffset={8}
      className="max-h-[80vh] w-[min(24rem,calc(100vw-2rem))] overflow-y-auto p-0"
    >
      <div className="flex items-center justify-between gap-3 px-4 pt-4">
        <p className="text-sm font-semibold">{t`Report this content`}</p>
        <Button
          variant="ghost"
          size="icon"
          className="size-7 shrink-0"
          icon={<X className="size-4" />}
          aria-label={t`Close`}
          onClick={onClose}
        />
      </div>

      <Command className="bg-transparent">
        <CommandList className="max-h-64 p-2">
          {VIEWER_REPORT_REASONS.map((value) => {
            const selected = reason === value;
            return (
              <CommandItem
                key={value}
                value={value}
                onSelect={() => setReason(value)}
                aria-selected={selected}
                className={cn(
                  "hover:bg-accent hover:text-accent-foreground cursor-pointer justify-between",
                  selected && "bg-accent text-accent-foreground",
                )}
              >
                <span>{reasonLabels[value]}</span>
                {selected ? <Check className="size-4" /> : null}
              </CommandItem>
            );
          })}
        </CommandList>
      </Command>

      {reason === "other" ? (
        <div className="space-y-2 border-t p-3">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor={`${id}-message`} className="text-xs">
              {t`What happened?`}
            </Label>
            <span className="text-muted-foreground text-xs tabular-nums">
              {message.length}/{VIEWER_REPORT_MESSAGE_MAX}
            </span>
          </div>
          <TextareaAutosize
            id={`${id}-message`}
            minRows={3}
            maxRows={6}
            maxLength={VIEWER_REPORT_MESSAGE_MAX}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder={t`Add any details that help us understand the issue.`}
            className="text-sm"
          />
        </div>
      ) : null}

      <div className="border-t p-3">
        <Button
          text={t`Send report`}
          loading={isPending}
          disabled={!canSubmit}
          onClick={submit}
          className="w-full"
        />
      </div>
    </PopoverContent>
  );
}
