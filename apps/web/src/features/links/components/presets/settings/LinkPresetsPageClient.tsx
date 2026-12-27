"use client";

import dynamic from "next/dynamic";
import { Trans, useLingui } from "@lingui/react/macro";

import { Switch } from "@hvelv/ui/components/switch";

import { PageLayout, ScaffoldContainer } from "@/components/layouts";
import { useLocalStorageQuery } from "@/hooks/query/useLocalStorage";

import { CreateLinkPresetButton } from "../../dialogs/CreateLinkPresetButton";

const LinkPresetsTable = dynamic(() =>
  import("./LinkPresetsTable").then((m) => ({
    default: m.LinkPresetsTable,
  })),
);

export function LinkPresetsPageClient({
  organizationSlug,
}: {
  organizationSlug: string;
}) {
  const { t } = useLingui();

  const [isMinimalView, setIsMinimalView] = useLocalStorageQuery<boolean>(
    "minimal-view",
    true,
  );

  return (
    <PageLayout
      title={t`Link Presets`}
      subtitle={t`Manage your organization link presets`}
      scaffoldSectionClassName="w-full pt-2 pb-6"
      size="small"
      primaryActions={
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <label
              htmlFor="minimal-view-toggle"
              className="text-muted-foreground text-xs"
            >
              <Trans>Minimal view</Trans>
            </label>
            <Switch
              id="minimal-view-toggle"
              checked={isMinimalView}
              onCheckedChange={setIsMinimalView}
            />
          </div>
          <CreateLinkPresetButton organizationSlug={organizationSlug} />
        </div>
      }
    >
      <ScaffoldContainer size="small">
        <LinkPresetsTable organizationSlug={organizationSlug} />
      </ScaffoldContainer>
    </PageLayout>
  );
}
