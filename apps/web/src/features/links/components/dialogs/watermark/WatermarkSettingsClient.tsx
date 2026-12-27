/* @license Enterprise */

"use client";

import dynamic from "next/dynamic";
import { useParams } from "next/navigation";
import { useLingui } from "@lingui/react/macro";

import { PageLayout, ScaffoldContainer } from "@/components/layouts";
import { useAdvancedGate } from "@/features/billing";
import { CreateWatermarkButton } from "@/features/links/components/dialogs/watermark/CreateWatermarkButton";
import { WATERMARK } from "@/lib/i18n/globalTerms";

const WatermarkConfigsTable = dynamic(() =>
  import("../../settings/watermark/WatermarkConfigsTable").then((m) => ({
    default: m.WatermarkConfigsTable,
  })),
);

export function WatermarkSettingsClient() {
  const { t } = useLingui();
  const params = useParams();
  const organizationSlug = String(params["slug"]);
  const wmGate = useAdvancedGate(organizationSlug, "linkSecure");

  return (
    <PageLayout
      title={t`${WATERMARK} Configurations`}
      subtitle={t`Manage your organization ${WATERMARK} configurations`}
      scaffoldSectionClassName="w-full pt-2 pb-6"
      size="small"
      primaryActions={
        <CreateWatermarkButton text={t`Create ${WATERMARK}`} gate={wmGate} />
      }
    >
      <ScaffoldContainer size="small">
        <WatermarkConfigsTable
          organizationSlug={organizationSlug}
          gate={wmGate}
        />
      </ScaffoldContainer>
      {wmGate.LimitDialog}
    </PageLayout>
  );
}
