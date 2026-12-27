"use client";

import { useLingui } from "@lingui/react/macro";

import { AccountPageLayout } from "./AccountPageLayout";
import { PasswordSettings } from "./settings/PasswordSettings";
import { TwoFactorSettings } from "./settings/TwoFactorSettings";

export function AccountSecurityPage() {
  const { t } = useLingui();

  return (
    <AccountPageLayout
      title={t`Security`}
      subtitle={t`Manage your password, two-factor authentication, and log-in methods`}
    >
      <div className="flex flex-col gap-6">
        <PasswordSettings />
        <TwoFactorSettings />
      </div>
    </AccountPageLayout>
  );
}
