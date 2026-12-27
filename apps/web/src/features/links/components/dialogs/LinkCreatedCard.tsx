"use client";

import { useEffect, useEffectEvent, useMemo, useTransition } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { Button } from "@hvelv/ui/components/button";
import { Check, Eye, Link2, Mail, X } from "@hvelv/ui/components/icons";

import { CopyButton } from "@/components/common/CopyButton";
import { lockIcon } from "@/features/billing";
import { APP_BASE_URL } from "@/features/links/components/utils/linkUrl";
import { buildLinkPreviewUrl } from "@/features/links/shared/viewerUrl.ts";
import type { InviteContext } from "@/features/sharing";
import { useCopyText } from "@/hooks/ui/useCopyText";
import { generatePreviewToken } from "@/lib/actions/link";

type LinkCreatedKind = InviteContext;

interface LinkCreatedCardProps {
  open: boolean;
  url: string;
  linkId: string;
  organizationId: string;
  kind?: LinkCreatedKind | undefined;
  linkName?: string | null | undefined;
  inviteLocked?: boolean | undefined;
  onSendEmail: () => void;
  onClose: () => void;
}

export function LinkCreatedCard({
  open,
  url,
  linkId,
  organizationId,
  kind = "DOCUMENT",
  linkName,
  inviteLocked = false,
  onSendEmail,
  onClose,
}: LinkCreatedCardProps) {
  const { t } = useLingui();
  const {
    copied,
    copy: copyText,
    reset,
  } = useCopyText({
    onError: () => toast.error(t`Failed to copy link`),
  });
  const [isPreviewPending, startPreviewTransition] = useTransition();

  const copy = useMemo(() => {
    if (kind === "FILE_REQUEST") {
      return {
        title: t`Collect link created`,
        description: t`Share this link so people can upload files. Copy it or email it to your contacts.`,
      };
    }
    if (kind === "DATAROOM") {
      return {
        title: t`Dataroom link created`,
        description: t`Copy it or email it straight to your contacts.`,
      };
    }
    return {
      title: t`Link created`,
      description: t`Copy it or email it straight to your contacts.`,
    };
  }, [kind, t]);

  useEffect(() => {
    if (!open) reset();
  }, [open, reset]);

  const onEscapeClose = useEffectEvent(() => {
    onClose();
  });

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onEscapeClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const handlePreview = () => {
    startPreviewTransition(async () => {
      try {
        const result = await generatePreviewToken({
          linkId,
          organizationId,
        });

        if (!result.success) {
          toast.error(result.error || t`Failed to generate preview token`);
          return;
        }

        const previewUrl = buildLinkPreviewUrl(
          linkId,
          result.data.token,
          APP_BASE_URL,
        );
        window.open(previewUrl, "_blank", "noopener,noreferrer");
      } catch {
        toast.error(t`Failed to generate preview token`);
      }
    });
  };

  return (
    <>
      {open ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
          <button
            type="button"
            aria-label={t`Dismiss`}
            onClick={onClose}
            className="bg-foreground/20 absolute inset-0 backdrop-blur-sm"
          />

          <div
            role="dialog"
            aria-modal="true"
            aria-label={copy.title}
            className="bg-background relative z-10 w-full max-w-md overflow-hidden rounded-2xl border shadow-2xl"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label={t`Close`}
              className="text-muted-foreground hover:text-foreground hover:bg-muted absolute top-3 right-3 z-10 flex h-8 w-8 items-center justify-center rounded-full transition-colors"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="from-primary/10 relative flex flex-col items-center gap-3 bg-linear-to-b to-transparent px-6 pt-9 pb-5 text-center">
              <div className="bg-primary/15 text-primary ring-primary/5 flex h-14 w-14 items-center justify-center rounded-full ring-8">
                <Check className="h-7 w-7" strokeWidth={2.5} />
              </div>
              <div className="space-y-1">
                <h2 className="text-foreground text-lg font-semibold">
                  {copy.title}
                </h2>
                {linkName ? (
                  <p className="text-foreground text-sm font-medium">
                    {linkName}
                  </p>
                ) : null}
                <p className="text-muted-foreground text-sm">
                  {copy.description}
                </p>
              </div>
            </div>

            <div className="px-6">
              <div className="border-border bg-muted/40 flex items-center gap-2 rounded-md border p-1.5">
                <Link2 className="text-muted-foreground h-4 w-4 shrink-0" />
                <span className="text-foreground flex-1 truncate font-mono text-xs">
                  {url}
                </span>
                <CopyButton
                  text={url}
                  copy={{ copied, copy: copyText }}
                  variant="default"
                  size="sm"
                  className="shrink-0"
                  copyErrorMessage={t`Failed to copy link`}
                />
              </div>
            </div>

            <div className="flex flex-col gap-2 px-6 pt-4 pb-6">
              <Button
                type="button"
                onClick={onSendEmail}
                icon={lockIcon(inviteLocked, <Mail className="h-4 w-4" />)}
                text={t`Send via email`}
                className="w-full justify-center"
              />
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handlePreview}
                  disabled={isPreviewPending}
                  icon={<Eye className="h-4 w-4" />}
                  text={t`Preview link`}
                  className="flex-1 justify-center"
                />
                <Button
                  type="button"
                  variant="ghost"
                  onClick={onClose}
                  text={t`Done`}
                  className="flex-1 justify-center"
                />
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
