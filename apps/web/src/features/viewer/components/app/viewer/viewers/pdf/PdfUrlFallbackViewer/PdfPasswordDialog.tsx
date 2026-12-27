"use client";

import { useState, type SubmitEvent } from "react";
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
import { Input } from "@hvelv/ui/components/input";
import { Label } from "@hvelv/ui/components/label";

interface PdfPasswordDialogProps {
  open: boolean;
  message: string;
  isIncorrect?: boolean | undefined;
  container?: HTMLElement | undefined;
  onSubmit: (password: string) => void;
  onCancel: () => void;
}

export function PdfPasswordDialog({
  open,
  message,
  isIncorrect = false,
  container,
  onSubmit,
  onCancel,
}: PdfPasswordDialogProps) {
  const { t } = useLingui();
  const [password, setPassword] = useState("");

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!password) return;
    onSubmit(password);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onCancel();
      }}
    >
      <DialogContent size="small" className="sm:max-w-md" container={container}>
        <DialogHeader>
          <DialogTitle>
            <Trans>Password</Trans>
          </DialogTitle>
          <DialogDescription>
            <span id="pdf-password-description">{message}</span>
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit}>
          <DialogSection className="space-y-2">
            <Label htmlFor="pdf-password">
              <Trans>Password</Trans>
            </Label>
            <Input
              id="pdf-password"
              type="password"
              autoComplete="current-password"
              placeholder={t`Enter password`}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              aria-invalid={isIncorrect}
              aria-describedby="pdf-password-description"
              className={
                isIncorrect ? "border-destructive focus:border-destructive" : ""
              }
            />
          </DialogSection>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              text={t`Cancel`}
            />
            <Button type="submit" disabled={!password} text={t`Continue`} />
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
