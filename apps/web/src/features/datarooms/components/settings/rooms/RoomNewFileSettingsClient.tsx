"use client";

import { useLingui } from "@lingui/react/macro";

import { PageLayout, ScaffoldContainer } from "@/components/layouts";

import { RoomNewFilePolicySettings } from "./RoomNewFilePolicySettings";

export function RoomNewFileSettingsClient() {
  const { t } = useLingui();

  return (
    <PageLayout
      title={t`New files on dataroom links`}
      subtitle={t`Default behavior when you add documents to a dataroom and a link already uses per-item permissions`}
      scaffoldSectionClassName="w-full pt-2 pb-6"
      size="small"
    >
      <ScaffoldContainer size="small">
        <RoomNewFilePolicySettings />
      </ScaffoldContainer>
    </PageLayout>
  );
}
