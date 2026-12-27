"use client";

import dynamic from "next/dynamic";
import { useLingui } from "@lingui/react/macro";

import { PageLayout, ScaffoldContainer } from "@/components/layouts";
import { useOrgIdentity } from "@/features/organization";

import { CreateTagButton } from "../CreateTagButton";

const TagsTable = dynamic(() =>
  import("./TagsTable").then((m) => ({ default: m.TagsTable })),
);

export function TagsPageClient({
  organizationSlug,
}: {
  organizationSlug: string;
}) {
  return <TagsPageContent organizationSlug={organizationSlug} />;
}

function TagsPageContent({ organizationSlug }: { organizationSlug: string }) {
  const { t } = useLingui();
  const { can } = useOrgIdentity();
  const canManage = can("admin");

  return (
    <PageLayout
      title={t`Tags`}
      subtitle={t`Create and manage tags to organize your links`}
      scaffoldSectionClassName="w-full pt-2 pb-6"
      size="small"
      primaryActions={
        canManage ? (
          <CreateTagButton organizationSlug={organizationSlug} />
        ) : undefined
      }
    >
      <ScaffoldContainer size="small">
        <TagsTable organizationSlug={organizationSlug} />
      </ScaffoldContainer>
    </PageLayout>
  );
}
