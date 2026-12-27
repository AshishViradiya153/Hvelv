"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { toast } from "sonner";
import { useDebouncedCallback } from "use-debounce";

import { isValidDomainFormat } from "@hvelv/shared/lib/domain";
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
import {
  AlertCircle,
  Binoculars,
  CheckCircle2,
  Milestone,
} from "@hvelv/ui/components/icons";
import { Input } from "@hvelv/ui/components/input";
import { Label } from "@hvelv/ui/components/label";
import { Spinner } from "@hvelv/ui/components/spinner";
import { Switch } from "@hvelv/ui/components/switch";

import { readRestErrorBody } from "@/lib/api/clientErrors";
import { orgFetch } from "@/lib/fetcher";
import { DOMAIN } from "@/lib/i18n/globalTerms";

type DomainStatus =
  "checking" | "conflict" | "has site" | "available" | "invalid" | "idle";

interface AddDomainDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: (() => void) | undefined;
}

export function AddDomainDialog({
  open,
  onOpenChange,
  onSuccess,
}: AddDomainDialogProps) {
  const { t } = useLingui();
  const [domain, setDomain] = useState("");
  const [domainStatus, setDomainStatus] = useState<DomainStatus>("idle");
  const [expiredUrl, setExpiredUrl] = useState("");
  const [notFoundUrl, setNotFoundUrl] = useState("");
  const [showExpiredUrl, setShowExpiredUrl] = useState(false);
  const [showNotFoundUrl, setShowNotFoundUrl] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const validateRequestId = useRef(0);

  const statusConfig = useMemo(
    (): Record<
      DomainStatus,
      {
        prefix?: string | undefined;
        useStrong?: boolean | undefined;
        suffix?: string | undefined;
        icon?: React.ElementType | undefined;
        className?: string | undefined;
        message?: string | undefined;
      }
    > => ({
      checking: {
        prefix: t`Checking availability for`,
        useStrong: true,
        suffix: "...",
        icon: Spinner,
      },
      conflict: {
        suffix: t`is already in use.`,
        icon: AlertCircle,
        className: "bg-destructive/10 text-destructive",
      },
      "has site": {
        suffix: t`is currently pointing to an existing website. Only proceed if you're sure you want to use this ${DOMAIN} for your links.`,
        icon: AlertCircle,
        className: "bg-warning/10 text-warning",
      },
      available: {
        suffix: t`is ready to connect.`,
        icon: CheckCircle2,
        className: "bg-primary/10 text-primary",
      },
      invalid: {
        suffix: t`is not a registrable domain. Use a domain you control, like example.com.`,
        icon: AlertCircle,
        className: "bg-destructive/10 text-destructive",
      },
      idle: {
        message: t`Enter a valid ${DOMAIN} to check availability.`,
      },
    }),
    [t],
  );

  const debouncedValidateDomain = useDebouncedCallback(
    async (value: string) => {
      if (!isValidDomainFormat(value)) {
        setDomainStatus("idle");
        return;
      }

      const requestId = ++validateRequestId.current;
      setDomainStatus("checking");
      try {
        const response = await orgFetch(
          `/api/v1/domains/${encodeURIComponent(value)}/validate`,
        );
        const body: unknown = await response.json();
        if (requestId !== validateRequestId.current) {
          return;
        }
        const dataField =
          typeof body === "object" && body !== null && "data" in body
            ? body.data
            : undefined;
        const nestedStatus =
          typeof dataField === "object" &&
          dataField !== null &&
          "status" in dataField &&
          typeof dataField.status === "string"
            ? dataField.status
            : undefined;
        const rootStatus =
          typeof body === "object" &&
          body !== null &&
          "status" in body &&
          typeof body.status === "string"
            ? body.status
            : undefined;
        const nextStatus = nestedStatus ?? rootStatus;
        if (
          nextStatus === "conflict" ||
          nextStatus === "has site" ||
          nextStatus === "available" ||
          nextStatus === "invalid"
        ) {
          setDomainStatus(nextStatus);
        } else {
          setDomainStatus("idle");
        }
      } catch {
        if (requestId !== validateRequestId.current) {
          return;
        }
        setDomainStatus("idle");
      }
    },
    500,
  );

  useEffect(() => {
    return () => {
      debouncedValidateDomain.cancel();
    };
  }, [debouncedValidateDomain]);

  const handleDomainChange = (value: string) => {
    setDomain(value);
    setDomainStatus("idle");
    validateRequestId.current += 1;
    void debouncedValidateDomain(value);
  };

  const domainPayload = () => ({
    slug: domain,
    expiredUrl: showExpiredUrl && expiredUrl ? expiredUrl : null,
    notFoundUrl: showNotFoundUrl && notFoundUrl ? notFoundUrl : null,
  });

  const handleSubmit = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSubmitting(true);

    const promise = orgFetch(`/api/v1/domains`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": crypto.randomUUID(),
      },
      body: JSON.stringify(domainPayload()),
    }).then(async (response) => {
      if (!response.ok) {
        const body: unknown = await response.json().catch(() => null);
        if (response.status === 422 || response.status === 409) {
          setDomainStatus("conflict");
        }
        throw new Error(
          readRestErrorBody(body, response.status, t`Failed to add ${DOMAIN}`)
            .message,
        );
      }
      onOpenChange(false);
      onSuccess?.();
    });

    toast.promise(promise, {
      loading: t`Adding ${DOMAIN}...`,
      success: t`${DOMAIN} added successfully`,
      error: (error: Error) => error.message || t`Failed to add ${DOMAIN}`,
    });

    void promise.finally(() => {
      setIsSubmitting(false);
    });
  };

  const currentStatusProps = statusConfig[domainStatus];
  const busy = isSubmitting;
  const saveDisabled =
    !["available", "has site"].includes(domainStatus) || !domain || busy;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[600px]">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>
              <Trans>Add {DOMAIN}</Trans>
            </DialogTitle>
            <DialogDescription className="sr-only">
              <Trans>
                Add a custom {DOMAIN} to use with your links and data rooms.
              </Trans>
            </DialogDescription>
          </DialogHeader>

          <DialogSection className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="domain">
                <Trans>Your {DOMAIN}</Trans>
              </Label>
              <div
                className={`rounded-lg p-1 ${
                  currentStatusProps.className || "bg-muted"
                }`}
              >
                <div className="border-border bg-background flex rounded-md border">
                  <Input
                    id="domain"
                    placeholder="example.com"
                    value={domain}
                    onChange={(e) => handleDomainChange(e.target.value)}
                    disabled={busy}
                    className="border-0 focus-visible:ring-0"
                    autoFocus
                  />
                </div>

                {domainStatus !== "idle" && (
                  <div className="flex items-center justify-between gap-4 p-2 text-sm">
                    <p>
                      {currentStatusProps.prefix && (
                        <span>{currentStatusProps.prefix} </span>
                      )}
                      {currentStatusProps.useStrong ? (
                        <strong className="font-semibold underline underline-offset-2">
                          {domain}
                        </strong>
                      ) : (
                        <span className="font-semibold underline underline-offset-2">
                          {domain}
                        </span>
                      )}{" "}
                      {currentStatusProps.suffix}
                    </p>
                    {currentStatusProps.icon && (
                      <currentStatusProps.icon className="h-5 w-5 shrink-0" />
                    )}
                  </div>
                )}
                {domainStatus === "idle" && (
                  <div className="text-muted-foreground p-2 text-sm">
                    {currentStatusProps.message}
                  </div>
                )}
              </div>
            </div>

            <div className="bg-border h-px" />

            <div className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="border-border bg-muted hidden rounded-lg border p-2 sm:block">
                      <Milestone className="text-muted-foreground h-5 w-5" />
                    </div>
                    <div>
                      <Label
                        htmlFor="expired-toggle"
                        className="text-sm font-medium"
                      >
                        <Trans>Expired link redirect</Trans>
                      </Label>
                      <p className="text-muted-foreground text-xs">
                        <Trans>
                          Redirect when someone opens a link on this {DOMAIN}{" "}
                          that has expired
                        </Trans>
                      </p>
                    </div>
                  </div>
                  <Switch
                    id="expired-toggle"
                    checked={showExpiredUrl}
                    onCheckedChange={setShowExpiredUrl}
                    disabled={busy}
                  />
                </div>
                {showExpiredUrl && (
                  <Input
                    id="expiredUrl"
                    type="url"
                    placeholder="https://example.com/expired"
                    value={expiredUrl}
                    onChange={(e) => setExpiredUrl(e.target.value)}
                    disabled={busy}
                  />
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="border-border bg-muted hidden rounded-lg border p-2 sm:block">
                      <Binoculars className="text-muted-foreground h-5 w-5" />
                    </div>
                    <div>
                      <Label
                        htmlFor="notFound-toggle"
                        className="text-sm font-medium"
                      >
                        <Trans>404 (not found) redirect</Trans>
                      </Label>
                      <p className="text-muted-foreground text-xs">
                        <Trans>
                          Redirect when someone opens a link on this {DOMAIN}{" "}
                          that doesn&apos;t exist or was removed
                        </Trans>
                      </p>
                    </div>
                  </div>
                  <Switch
                    id="notFound-toggle"
                    checked={showNotFoundUrl}
                    onCheckedChange={setShowNotFoundUrl}
                    disabled={busy}
                  />
                </div>
                {showNotFoundUrl && (
                  <Input
                    id="notFoundUrl"
                    type="url"
                    placeholder="https://example.com/404"
                    value={notFoundUrl}
                    onChange={(e) => setNotFoundUrl(e.target.value)}
                    disabled={busy}
                  />
                )}
              </div>
            </div>
          </DialogSection>

          <DialogFooter>
            <div className="flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row sm:gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={busy}
                text={t`Cancel`}
                className="w-full sm:w-auto"
              />
              <Button
                type="submit"
                disabled={saveDisabled}
                loading={isSubmitting}
                text={t`Add ${DOMAIN}`}
                className="w-full sm:w-auto"
              />
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
