"use client";

import type { ReactNode } from "react";
import { Trans } from "@lingui/react/macro";

import { Switch } from "@hvelv/ui/components/switch";

import { PageLayout, ScaffoldContainer } from "@/components/layouts";
import { useLocalStorageQuery } from "@/hooks/query/useLocalStorage";

/** Shared create/edit page chrome for link presets (minimal-view toggle). */
export function LinkPresetEndpointShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  const [isMinimalView, setIsMinimalView] = useLocalStorageQuery<boolean>(
    "minimal-view",
    true,
  );

  return (
    <PageLayout
      title={title}
      subtitle={subtitle}
      scaffoldSectionClassName="w-full pt-2 pb-6"
      size="small"
      primaryActions={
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
      }
    >
      <ScaffoldContainer size="small">{children}</ScaffoldContainer>
    </PageLayout>
  );
}
