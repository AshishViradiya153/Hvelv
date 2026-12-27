"use client";

import { useLingui } from "@lingui/react/macro";

import {
  AppearanceSettings,
  DataroomQAViewSettings,
  SidebarBehaviorSettings,
} from "@/features/organization";

import { AccountPageLayout } from "./AccountPageLayout";
import { LanguageSettings } from "./settings/LanguageSettings";
import { TimezoneSettings } from "./settings/TimezoneSettings";

export function AccountExperiencePage() {
  const { t } = useLingui();

  return (
    <AccountPageLayout
      title={t`Experience`}
      subtitle={t`Manage your experience settings`}
    >
      <div className="space-y-6">
        <AppearanceSettings />
        <SidebarBehaviorSettings />
        <DataroomQAViewSettings />
        <LanguageSettings />
        <TimezoneSettings />
      </div>
    </AccountPageLayout>
  );
}
