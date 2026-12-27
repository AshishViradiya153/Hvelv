"use client";

import { useState } from "react";
import { useLingui } from "@lingui/react/macro";

import { canonicalEmail, EMAIL_REGEX } from "@hvelv/shared/lib/recipientEmails";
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
import { Input } from "@hvelv/ui/components/input";

import { DownloadNotifyOptIn } from "@/features/viewer/components/downloads/DownloadNotifyOptIn";

interface BulkExportEmailDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (email: string, emailOptIn: boolean) => void;
  knownEmail?: string | null | undefined;
}

export function BulkExportEmailDialog({
  open,
  onOpenChange,
  onConfirm,
  knownEmail,
}: BulkExportEmailDialogProps) {
  const { t } = useLingui();
  const known = knownEmail?.trim() || "";
  const hasKnown = Boolean(known);
  const [email, setEmail] = useState("");
  const [emailOptIn, setEmailOptIn] = useState(false);
  const [prevOpen, setPrevOpen] = useState(open);
  if (prevOpen !== open) {
    setPrevOpen(open);
    if (open) {
      setEmail(known);
      setEmailOptIn(false);
    } else {
      setEmail("");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Download className="text-primary h-4 w-4" />
            <span>{t`Start export`}</span>
          </DialogTitle>
          <DialogDescription>
            {t`Your ZIP will appear in Downloads for this link. Available for 3 days.`}
          </DialogDescription>
        </DialogHeader>
        <DialogSection className="space-y-4 pb-2">
          <DownloadNotifyOptIn
            id="viewer-export-reminder"
            checked={emailOptIn}
            onCheckedChange={setEmailOptIn}
            knownEmail={hasKnown ? known : null}
          />

          {emailOptIn ? (
            <div className="space-y-1.5">
              <Input
                type="email"
                autoComplete="email"
                placeholder={t`you@company.com`}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={!EMAIL_REGEX.test(email.trim())}
              />
              {!email.trim() ? (
                <p className="text-destructive text-xs">{t`Email is required for reminder.`}</p>
              ) : !EMAIL_REGEX.test(email.trim()) ? (
                <p className="text-destructive text-xs">{t`Enter a valid email address.`}</p>
              ) : hasKnown &&
                canonicalEmail(email) !== canonicalEmail(known) ? (
                <p className="text-muted-foreground text-xs">{t`We'll update your contact email.`}</p>
              ) : null}
            </div>
          ) : null}
          <p className="text-muted-foreground bg-muted/40 rounded-md border px-2.5 py-2 text-xs leading-relaxed">
            {t`Notion pages are excluded. Reminder has no direct link; open this link again → Downloads to get your ZIP.`}
          </p>
        </DialogSection>
        <DialogFooter>
          <Button
            variant="secondary"
            onClick={() => onOpenChange(false)}
            text={t`Cancel`}
          />
          <Button
            onClick={() => onConfirm(email.trim(), emailOptIn)}
            disabled={
              emailOptIn && (!email.trim() || !EMAIL_REGEX.test(email.trim()))
            }
            icon={<Download className="h-4 w-4" />}
            text={t`Start export`}
          />
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
