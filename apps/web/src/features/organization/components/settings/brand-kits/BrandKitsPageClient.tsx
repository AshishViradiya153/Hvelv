"use client";

import dynamic from "next/dynamic";
import { useLingui } from "@lingui/react/macro";

import { PageLayout, ScaffoldContainer } from "@/components/layouts";
import { CreateBrandKitButton } from "@/features/organization/components/settings/brand-kits/CreateBrandKitButton";
import { useBrandKitsNav } from "@/features/organization/components/settings/brand-kits/hooks/useBrandKitsNav";
import { toNavigationItems } from "@/features/organization/components/settings/nav/settingsNav";

const BrandKitsGrid = dynamic(() =>
  import("@/features/organization/components/settings/brand-kits/BrandKitsGrid").then(
    (m) => ({
      default: m.BrandKitsGrid,
    }),
  ),
);

export function BrandKitsPageClient({
  organizationSlug,
}: {
  organizationSlug: string;
}) {
  const { t } = useLingui();
  const nav = useBrandKitsNav(organizationSlug);

  return (
    <PageLayout
      title={t`Brand Kits`}
      subtitle={t`Custom branding for document, dataroom, and upload links`}
      scaffoldSectionClassName="w-full pt-2 pb-6"
      size="small"
      navigationItems={toNavigationItems(nav, "manage")}
      primaryActions={
        <CreateBrandKitButton organizationSlug={organizationSlug} />
      }
    >
      <ScaffoldContainer size="small">
        <BrandKitsGrid organizationSlug={organizationSlug} />
      </ScaffoldContainer>
    </PageLayout>
  );
}
