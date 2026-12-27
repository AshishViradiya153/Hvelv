"use client";

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { readRestErrorBody } from "@/lib/api/clientErrors";
import { orgFetch } from "@/lib/fetcher";
import { DOMAIN } from "@/lib/i18n/globalTerms";

function fieldOf(value: unknown, key: string): unknown {
  return typeof value === "object" && value !== null && key in value
    ? value[key as keyof typeof value]
    : undefined;
}

function stringField(value: unknown, key: string): string | undefined {
  const field = fieldOf(value, key);
  return typeof field === "string" ? field : undefined;
}

export function DomainConnectCallback({
  onComplete,
}: {
  onComplete?: (() => void) | undefined;
}) {
  const { t } = useLingui();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const handled = useRef(false);

  useEffect(() => {
    const state = searchParams.get("state");
    const error = searchParams.get("error");
    const errorDescription = searchParams.get("error_description");
    const domainConnect = searchParams.get("domain_connect");

    if (domainConnect !== "1") {
      handled.current = false;
      return;
    }
    if (handled.current) {
      return;
    }
    handled.current = true;

    const clearParams = () => {
      const next = new URLSearchParams(searchParams.toString());
      next.delete("state");
      next.delete("error");
      next.delete("error_description");
      next.delete("domain_connect");
      const qs = next.toString();
      const url = qs ? `${pathname}?${qs}` : pathname;
      window.history.replaceState(window.history.state, "", url);
    };

    if (error) {
      toast.error(
        errorDescription === "user_cancel"
          ? t`Vercel domain setup was cancelled. You can finish DNS setup manually.`
          : t`Vercel domain setup failed. You can finish DNS setup manually.`,
      );
      clearParams();
      onComplete?.();
      return;
    }

    if (!state) {
      clearParams();
      return;
    }

    const promise = (async () => {
      const resolveResult = await orgFetch(
        `/api/v1/domains/domain-connect?state=${encodeURIComponent(state)}`,
      );
      const resolved: unknown = await resolveResult.json().catch(() => null);

      const domainSlug =
        stringField(fieldOf(resolved, "data"), "domainSlug") ??
        stringField(resolved, "domainSlug");
      if (!resolveResult.ok || !domainSlug) {
        throw new Error(
          readRestErrorBody(
            resolved,
            resolveResult.status,
            t`Invalid Domain Connect return. Refresh and check your ${DOMAIN}.`,
          ).message ||
            t`Invalid Domain Connect return. Refresh and check your ${DOMAIN}.`,
        );
      }

      const verifyResult = await orgFetch(
        `/api/v1/domains/${encodeURIComponent(domainSlug)}/verify`,
        {
          method: "POST",
          headers: { "Idempotency-Key": crypto.randomUUID() },
        },
      );
      const verification: unknown = await verifyResult.json().catch(() => null);

      if (!verifyResult.ok) {
        throw new Error(
          readRestErrorBody(
            verification,
            verifyResult.status,
            t`Failed to verify ${DOMAIN}`,
          ).message,
        );
      }

      return (fieldOf(verification, "data") ?? verification) as {
        status?: string | undefined;
      };
    })();

    toast.promise(promise, {
      loading: t`Verifying ${DOMAIN}...`,
      success: (data) =>
        data.status === "Valid Configuration"
          ? t`${DOMAIN} connected via Vercel`
          : t`Returned from Vercel. DNS may still be propagating - refresh status in a minute.`,
      error: (err: Error) =>
        err.message ||
        t`DNS may still be propagating. Check configuration and refresh.`,
    });

    void promise.finally(() => {
      clearParams();
      onComplete?.();
    });
  }, [searchParams, pathname, t, onComplete]);

  return null;
}
