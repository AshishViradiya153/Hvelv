"use client";

import { Trans, useLingui } from "@lingui/react/macro";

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
import { Check, Copy } from "@hvelv/ui/components/icons";
import { Input } from "@hvelv/ui/components/input";

import { useCopyText } from "@/hooks/ui/useCopyText";

export function SecretDialog({
  open,
  secret,
  onClose,
}: {
  open: boolean;
  secret: string;
  onClose: () => void;
}) {
  const { t } = useLingui();
  const { copied, copy, reset } = useCopyText();

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          reset();
          onClose();
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            <Trans>Save your signing secret</Trans>
          </DialogTitle>
          <DialogDescription>
            <Trans>
              This secret is shown only once. Use it to verify webhook
              signatures.
            </Trans>
          </DialogDescription>
        </DialogHeader>
        <DialogSection>
          <div className="flex items-center gap-2">
            <Input
              readOnly
              value={secret}
              className="font-mono"
              autoComplete="off"
              autoFocus
            />
            <Button
              type="button"
              variant="secondary"
              size="icon"
              tooltip={copied ? t`Copied` : t`Copy secret`}
              onClick={() => copy(secret)}
              icon={
                copied ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <Copy className="h-4 w-4" />
                )
              }
            />
          </div>
        </DialogSection>
        <DialogFooter>
          <Button
            onClick={() => {
              reset();
              onClose();
            }}
            text={t`Done`}
          />
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
