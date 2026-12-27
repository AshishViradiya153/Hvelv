"use client";

import { Trans } from "@lingui/react/macro";
import QRCode from "react-qr-code";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogSection,
  DialogTitle,
} from "@hvelv/ui/components/dialog";

interface QrCodeDialogProps {
  open: boolean;
  qrUri: string;
  onOpenChange: (open: boolean) => void;
}

export function QrCodeDialog({ open, qrUri, onOpenChange }: QrCodeDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="medium">
        <DialogHeader>
          <DialogTitle>
            <Trans>Authenticator QR code</Trans>
          </DialogTitle>
          <DialogDescription>
            <Trans>
              Open your authenticator app and scan this code to add Hvelv.
            </Trans>
          </DialogDescription>
        </DialogHeader>
        {qrUri ? (
          <DialogSection className="flex flex-col items-center gap-4">
            <div className="rounded-md border bg-white p-6">
              <QRCode value={qrUri} size={180} />
            </div>
            <p className="text-muted-foreground max-w-sm text-center text-xs">
              <Trans>
                Anyone who scans this code can add an authenticator to your
                account. Only show it on a device you trust.
              </Trans>
            </p>
          </DialogSection>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
