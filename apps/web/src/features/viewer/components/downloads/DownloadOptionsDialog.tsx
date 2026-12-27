"use client";

import { useState } from "react";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogSection,
  DialogTitle,
} from "@hvelv/ui/components/dialog";
import { Download } from "@hvelv/ui/components/icons";

import { DownloadNotifyOptIn } from "./DownloadNotifyOptIn";
import type { DownloadOptions } from "./types";

export function DownloadOptionsDialog({
  isOpen,
  onOpenChange,
  title,
  subtitle,
  accountEmail,
  starting,
  onStart,
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  subtitle?: string | undefined;
  accountEmail?: string | null | undefined;
  starting: boolean;
  onStart: (opts: DownloadOptions) => void;
}) {
  const { t } = useLingui();
  const [emailOptIn, setEmailOptIn] = useState(false);

  // Fresh dialog starts with the opt-in unchecked.
  const [prevOpen, setPrevOpen] = useState(isOpen);
  if (prevOpen !== isOpen) {
    setPrevOpen(isOpen);
    if (isOpen) {
      setEmailOptIn(false);
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Download className="text-primary h-4 w-4" />
            <span>{title}</span>
          </DialogTitle>
          {subtitle ? <DialogDescription>{subtitle}</DialogDescription> : null}
        </DialogHeader>
        <DialogSection className="space-y-5 pb-2">
          <div className="space-y-2">
            <h4 className="text-sm font-medium">{t`Available for`}</h4>
            <p className="text-muted-foreground text-xs">
              {t`Exports expire 3 days after creation (24-hour periods from now, not calendar days).`}
            </p>
          </div>

          <DownloadNotifyOptIn
            id="download-email-optin"
            checked={emailOptIn}
            onCheckedChange={setEmailOptIn}
            knownEmail={accountEmail}
          />
          <p className="text-muted-foreground bg-muted/40 rounded-md border px-2.5 py-2 text-xs leading-relaxed">
            {t`Notion pages are excluded from ZIPs. You'll track progress in Downloads.`}
          </p>
        </DialogSection>
        <DialogFooter>
          <Button
            variant="secondary"
            onClick={() => onOpenChange(false)}
            disabled={starting}
            text={t`Cancel`}
          />
          <Button
            onClick={() => onStart({ emailOptIn })}
            loading={starting}
            disabled={starting}
            icon={<Download className="h-4 w-4" />}
            text={t`Start export`}
          />
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
