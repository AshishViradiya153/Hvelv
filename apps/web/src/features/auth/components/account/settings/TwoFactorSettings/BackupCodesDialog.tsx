"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogSection,
  DialogTitle,
} from "@hvelv/ui/components/dialog";

import { downloadBackupCodes } from "@/features/auth";

interface BackupCodesDialogProps {
  open: boolean;
  codes: string[];
  onCopy: (codes: string[]) => void;
  onOpenChange: (open: boolean) => void;
}

export function BackupCodesDialog({
  open,
  codes,
  onCopy,
  onOpenChange,
}: BackupCodesDialogProps) {
  const { t } = useLingui();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="large">
        <DialogHeader>
          <DialogTitle>
            <Trans>Backup codes</Trans>
          </DialogTitle>
          <DialogDescription>
            <Trans>
              Old codes no longer work. Save these - each works once.
            </Trans>
          </DialogDescription>
        </DialogHeader>
        <DialogSection className="space-y-3">
          <ul className="bg-muted grid gap-2 rounded-md p-4 font-mono text-sm sm:grid-cols-2">
            {codes.map((code, i) => (
              <li key={`${i}-${code}`}>{code}</li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onCopy(codes)}
              text={t`Copy codes`}
            />
            <Button
              type="button"
              variant="outline"
              onClick={() => downloadBackupCodes(codes)}
              text={t`Download`}
            />
          </div>
        </DialogSection>
      </DialogContent>
    </Dialog>
  );
}
