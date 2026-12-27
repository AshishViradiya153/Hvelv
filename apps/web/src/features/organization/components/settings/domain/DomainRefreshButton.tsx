"use client";

import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { Button } from "@hvelv/ui/components/button";
import { RefreshCcw } from "@hvelv/ui/components/icons";

import type { Domain } from "@/features/organization/hooks/org/switcher/useDomains";
import { readRestErrorBody } from "@/lib/api/clientErrors";
import { orgFetch } from "@/lib/fetcher";

import { useDomainVerification } from "./useDomainVerification";

interface DomainRefreshButtonProps {
  domain: Domain;
  organizationSlug: string;
}

export function DomainRefreshButton({
  domain,
  organizationSlug,
}: DomainRefreshButtonProps) {
  const { t } = useLingui();
  // Status is read on demand via refetch() only: mounting must not fan out
  // one GET per domain row.
  const { isFetching, refetch } = useDomainVerification({
    domain,
    organizationSlug,
    enabled: false,
  });

  return (
    <Button
      variant="ghost"
      size="icon"
      className="h-8 w-8"
      tooltip={t`Refresh`}
      onClick={async (e) => {
        e.stopPropagation();
        try {
          // Verification mutates state (Vercel verify + DB write) - POST only.
          const response = await orgFetch(
            `/api/v1/domains/${domain.slug}/verify`,
            {
              method: "POST",
              headers: { "Idempotency-Key": crypto.randomUUID() },
            },
          );
          if (!response.ok) {
            const body: unknown = await response.json().catch(() => null);
            toast.error(
              readRestErrorBody(body, response.status, t`Verification failed`)
                .message,
            );
            return;
          }
        } catch {
          toast.error(t`Verification failed`);
          return;
        }
        void refetch();
      }}
      loading={isFetching}
      icon={
        <RefreshCcw className="h-4 w-4 shrink-0 -scale-100 transition-colors duration-200" />
      }
    />
  );
}
