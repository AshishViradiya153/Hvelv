"use client";

import { useState } from "react";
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
import { Input } from "@hvelv/ui/components/input";
import { Label } from "@hvelv/ui/components/label";
import { Switch } from "@hvelv/ui/components/switch";

import type { Domain } from "@/features/organization/hooks/org/switcher/useDomains";
import { readRestErrorBody } from "@/lib/api/clientErrors";
import { orgFetch } from "@/lib/fetcher";
import { DOMAIN } from "@/lib/i18n/globalTerms";

interface EditDomainDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  domain: Domain;
  onSuccess?: (() => void) | undefined;
}

export function EditDomainDialog({
  open,
  onOpenChange,
  domain,
  onSuccess,
}: EditDomainDialogProps) {
  const { t } = useLingui();
  const domainSlug = domain.slug;
  const [expiredUrl, setExpiredUrl] = useState(domain.expiredUrl || "");
  const [notFoundUrl, setNotFoundUrl] = useState(domain.notFoundUrl || "");
  const [primary, setPrimary] = useState(domain.primary);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const domainFormKey = [
    domain.slug,
    domain.expiredUrl ?? "",
    domain.notFoundUrl ?? "",
    domain.primary ? "1" : "0",
  ].join("\0");
  const [prevDomainKey, setPrevDomainKey] = useState(domainFormKey);
  const [prevOpen, setPrevOpen] = useState(open);

  if (open !== prevOpen || domainFormKey !== prevDomainKey) {
    setPrevOpen(open);
    setPrevDomainKey(domainFormKey);
    if (open) {
      setExpiredUrl(domain.expiredUrl || "");
      setNotFoundUrl(domain.notFoundUrl || "");
      setPrimary(domain.primary);
    }
  }

  const handleSubmit = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSubmitting(true);

    const promise = orgFetch(`/api/v1/domains/${domain.slug}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        expiredUrl: expiredUrl || null,
        notFoundUrl: notFoundUrl || null,
        primary,
      }),
    }).then(async (response) => {
      if (!response.ok) {
        const body: unknown = await response.json().catch(() => null);
        throw new Error(
          readRestErrorBody(
            body,
            response.status,
            t`Failed to update ${DOMAIN}`,
          ).message,
        );
      }
      onSuccess?.();
    });

    toast.promise(promise, {
      loading: t`Updating ${DOMAIN}...`,
      success: t`${DOMAIN} updated successfully`,
      error: (error: Error) => error.message || t`Failed to update ${DOMAIN}`,
    });

    void promise.finally(() => {
      setIsSubmitting(false);
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>
              <Trans>Edit {DOMAIN}</Trans>
            </DialogTitle>
            <DialogDescription className="sr-only">
              <Trans>
                Update {DOMAIN} settings for {domainSlug}
              </Trans>
            </DialogDescription>
          </DialogHeader>
          <DialogSection className="space-y-4">
            <div className="space-y-2">
              <Label>{DOMAIN}</Label>
              <Input value={domainSlug} disabled />
            </div>
            <div className="space-y-2">
              <Label htmlFor="expiredUrl">
                <Trans>Expired link redirect (Optional)</Trans>
              </Label>
              <p className="text-muted-foreground text-xs">
                <Trans>
                  When someone opens a link on this {DOMAIN} that has expired
                </Trans>
              </p>
              <Input
                id="expiredUrl"
                type="url"
                placeholder={t`https://example.com/expired`}
                value={expiredUrl}
                onChange={(e) => setExpiredUrl(e.target.value)}
                disabled={isSubmitting}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="notFoundUrl">
                <Trans>404 (not found) redirect (Optional)</Trans>
              </Label>
              <p className="text-muted-foreground text-xs">
                <Trans>
                  When someone opens a link on this {DOMAIN} that doesn&apos;t
                  exist or was removed
                </Trans>
              </p>
              <Input
                id="notFoundUrl"
                type="url"
                placeholder={t`https://example.com/404`}
                value={notFoundUrl}
                onChange={(e) => setNotFoundUrl(e.target.value)}
                disabled={isSubmitting}
              />
            </div>
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label htmlFor="primary">
                  <Trans>Primary {DOMAIN}</Trans>
                </Label>
                <p className="text-muted-foreground text-xs">
                  <Trans>Set as the default {DOMAIN} for new links</Trans>
                </p>
              </div>
              <Switch
                id="primary"
                checked={primary}
                onCheckedChange={setPrimary}
                disabled={isSubmitting}
              />
            </div>
          </DialogSection>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
              text={t`Cancel`}
            />
            <Button
              type="submit"
              disabled={isSubmitting}
              loading={isSubmitting}
              text={t`Save changes`}
            />
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
