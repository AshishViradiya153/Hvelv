"use client";

import { useLingui } from "@lingui/react/macro";

import { PASSKEYS } from "@/lib/i18n/globalTerms";

import { AccountPageLayout } from "./AccountPageLayout";
import { PasskeysSettings } from "./settings/PasskeysSettings";

export function AccountPasskeysPage() {
  const { t } = useLingui();

  return (
    <AccountPageLayout
      title={PASSKEYS}
      subtitle={t`Manage your ${PASSKEYS} and passwordless log in`}
    >
      <PasskeysSettings />
    </AccountPageLayout>
  );
}
