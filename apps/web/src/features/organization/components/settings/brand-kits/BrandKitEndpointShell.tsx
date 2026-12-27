"use client";

import { useState, type ReactNode } from "react";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { Eye, EyeOff } from "@hvelv/ui/components/icons";

import { PageLayout, ScaffoldContainer } from "@/components/layouts";
import { toNavigationItems } from "@/features/organization/components/settings/nav/settingsNav";

import { useBrandKitsNav } from "./hooks/useBrandKitsNav";

/** Shared create/edit page chrome for brand kits (preview toggle included). */
export function BrandKitEndpointShell({
  organizationSlug,
  title,
  navSection,
  children,
}: {
  organizationSlug: string;
  title: string;
  navSection: string;
  children: (showPreview: boolean) => ReactNode;
}) {
  const { t } = useLingui();
  const [showPreview, setShowPreview] = useState(false);
  const nav = useBrandKitsNav(organizationSlug);

  return (
    <PageLayout
      title={title}
      subtitle={t`Brand auth gates and share shells.`}
      scaffoldSectionClassName="w-full pt-2 pb-6"
      size="small"
      navigationItems={toNavigationItems(nav, navSection)}
      primaryActions={
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="text-muted-foreground hover:text-foreground h-7 gap-1 text-xs font-normal"
          icon={
            showPreview ? (
              <EyeOff className="h-3.5 w-3.5" />
            ) : (
              <Eye className="h-3.5 w-3.5" />
            )
          }
          text={showPreview ? t`Hide preview` : t`Preview`}
          onClick={() => setShowPreview((open) => !open)}
        />
      }
    >
      <ScaffoldContainer size="small">
        {children(showPreview)}
      </ScaffoldContainer>
    </PageLayout>
  );
}
