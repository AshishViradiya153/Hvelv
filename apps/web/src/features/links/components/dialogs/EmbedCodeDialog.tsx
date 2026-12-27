"use client";

import { useMemo } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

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
import { Textarea } from "@hvelv/ui/components/textarea";
import { copyToClipboard } from "@hvelv/ui/lib/utils";

import { buildIframeCode } from "@/lib/utils/embedSnippet";

interface EmbedCodeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  linkName?: string | null | undefined;
  embedViewerUrl: string;
  /** Embedding is a per-link opt-in; when off the snippet must not be shared. */
  enableEmbed: boolean;
}

function handleCopy(value: string, successMsg: string, errorMsg: string) {
  copyToClipboard(
    value,
    () => toast.success(successMsg),
    (error) => {
      console.error(errorMsg, error);
      toast.error(errorMsg);
    },
  );
}

export function EmbedCodeDialog({
  open,
  onOpenChange,
  linkName,
  embedViewerUrl,
  enableEmbed,
}: EmbedCodeDialogProps) {
  const { t } = useLingui();
  const embedUrl = useMemo(() => embedViewerUrl.trim(), [embedViewerUrl]);
  const iframeCode = useMemo(
    () => buildIframeCode(embedUrl, linkName, { width: 800, height: 600 }),
    [embedUrl, linkName],
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {linkName ? (
              <Trans>Embed “{linkName}”</Trans>
            ) : (
              <Trans>Embed link</Trans>
            )}
          </DialogTitle>
          <DialogDescription>
            <Trans>
              Copy this snippet into your website or app. It loads the dedicated
              embed viewer URL.
            </Trans>
          </DialogDescription>
        </DialogHeader>

        <DialogSection className="space-y-4 pt-1 pb-6">
          {!enableEmbed ? (
            <p className="text-destructive text-xs leading-relaxed">
              <Trans>
                Embedding is turned off for this link. Enable “Enable embedding”
                in the link settings before sharing embed code — the embed
                viewer refuses to render while it is off.
              </Trans>
            </p>
          ) : null}
          <div className="space-y-1.5">
            <p className="text-muted-foreground text-xs font-medium">
              <Trans>Embed URL</Trans>
            </p>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="bg-muted/60 text-foreground flex h-8 min-w-0 flex-1 items-center rounded-md px-3 font-mono text-xs">
                <span className="truncate">{embedUrl}</span>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="shrink-0"
                disabled={!enableEmbed}
                onClick={() =>
                  handleCopy(
                    embedUrl,
                    t`Embed URL copied to clipboard`,
                    t`Failed to copy embed URL`,
                  )
                }
                text={t`Copy URL`}
              />
            </div>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="embed-code"
              className="text-muted-foreground text-xs font-medium"
            >
              <Trans>Embed code</Trans>
            </label>
            <Textarea
              id="embed-code"
              value={iframeCode}
              readOnly
              rows={6}
              className="bg-muted/60 resize-none font-mono text-xs"
            />
            <p className="text-muted-foreground text-xs leading-relaxed">
              <Trans>
                This iframe uses your secure share link. For best results, place
                it inside a full-width container and control height with CSS or
                the inline style.
              </Trans>
            </p>
          </div>
        </DialogSection>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            text={t`Close`}
          />
          <Button
            disabled={!enableEmbed}
            onClick={() =>
              handleCopy(
                iframeCode,
                t`Embed code copied to clipboard`,
                t`Failed to copy embed code`,
              )
            }
            text={t`Copy embed code`}
          />
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
