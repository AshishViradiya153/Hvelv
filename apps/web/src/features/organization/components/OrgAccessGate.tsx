"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { Building2 } from "@hvelv/ui/components/icons";

import { isBillingPath, isOrgAccessDenied } from "@/features/billing";
import useOrgSubscription from "@/features/organization/hooks/billing/useOrgSubscription";
import { readErrorStatus } from "@/lib/api/clientErrors";
import { accountRoutes } from "@/lib/utils/routes/accountRoutes";
import { orgSettingsUrl } from "@/lib/utils/routes/settingsRoutes";

import { useOrg } from "./OrgProvider";

function GateHold() {
  return null; // no skeleton: keep previous page on soft navs
}

function InviteHold() {
  return (
    <div
      className="flex min-h-[40vh] items-center justify-center p-6"
      aria-hidden="true"
    >
      <Building2 className="text-muted-foreground/40 h-10 w-10" />
    </div>
  );
}

function TwoFactorRequired() {
  const { t } = useLingui();
  const router = useRouter();

  return (
    <div className="flex min-h-[40vh] flex-col items-center justify-center gap-4 p-6 text-center">
      <div className="space-y-2">
        <h1 className="text-foreground text-2xl font-semibold">
          <Trans>Two-factor authentication required</Trans>
        </h1>
        <p className="text-muted-foreground mx-auto max-w-md text-sm">
          <Trans>
            This organization requires two-factor authentication. Enable it in
            your account security settings to continue.
          </Trans>
        </p>
      </div>
      <Button
        type="button"
        onClick={() => router.replace(accountRoutes.security)}
        text={t`Enable two-factor authentication`}
      />
    </div>
  );
}

function errorCode(error: unknown): string | undefined {
  if (!error || typeof error !== "object" || !("code" in error))
    return undefined;
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" ? code : undefined;
}

function OrgAccessDenied({ onRetry }: { onRetry: () => void }) {
  const { t } = useLingui();
  const router = useRouter();

  return (
    <div className="flex min-h-[40vh] flex-col items-center justify-center gap-4 p-6 text-center">
      <div className="space-y-2">
        <h1 className="text-foreground text-2xl font-semibold">
          <Trans>Organization unavailable</Trans>
        </h1>
        <p className="text-muted-foreground mx-auto max-w-md text-sm">
          <Trans>
            This organization doesn&apos;t exist, or you don&apos;t have access
            to it.
          </Trans>
        </p>
      </div>
      <div className="flex justify-center gap-3">
        <Button
          type="button"
          variant="outline"
          onClick={onRetry}
          text={t`Try again`}
        />
        <Button
          type="button"
          onClick={() => router.replace("/organizations")}
          text={t`Go to organizations`}
        />
      </div>
    </div>
  );
}

export function OrgAccessGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const {
    slug,
    organizationId,
    isPending: orgIsPending,
    error: orgError,
    refetch: refetchOrg,
  } = useOrg();
  const {
    subscription: sub,
    isPending: billIsPending,
    hasPaymentMethod: hasPm,
    billingEnabled: billed,
    error: billError,
    ready: billReady,
    subscriptionLoadFailed,
  } = useOrgSubscription({
    organizationSlug: slug,
    enabled: Boolean(organizationId),
  });

  const onBilling = isBillingPath(pathname);
  const orgFailed = Boolean(orgError) && !organizationId && !orgIsPending;
  const inviteConflict = readErrorStatus(orgError) === 409;
  const loading = orgIsPending || (Boolean(organizationId) && billIsPending);

  const denied = isOrgAccessDenied({
    billReady,
    billError,
    billingEnabled: billed,
    subscriptionLoadFailed,
    subscription: sub,
    hasPaymentMethod: hasPm,
  });

  const goBilling =
    !loading && Boolean(organizationId) && denied && !onBilling && !orgFailed;

  useEffect(() => {
    if (!goBilling) return;
    router.replace(orgSettingsUrl(slug, "billing"));
  }, [goBilling, router, slug]);

  if (goBilling) {
    return <GateHold />;
  }

  if (orgFailed && inviteConflict) {
    return <InviteHold />;
  }

  if (orgFailed && errorCode(orgError) === "two_factor_required") {
    return <TwoFactorRequired />;
  }

  if (orgFailed) {
    return <OrgAccessDenied onRetry={() => void refetchOrg()} />;
  }

  return <>{children}</>;
}
