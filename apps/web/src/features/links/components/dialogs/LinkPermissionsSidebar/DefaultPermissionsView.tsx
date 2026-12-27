"use client";

import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import {
  CheckCircle2,
  Download,
  Eye,
  Settings,
} from "@hvelv/ui/components/icons";

import { RoomNewFilesPolicyPanel } from "@/features/datarooms";

interface DefaultPermissionsViewProps {
  linkId: string;
  organizationSlug: string;
  onCustomizePermissions: () => void;
}

export function DefaultPermissionsView({
  linkId,
  organizationSlug,
  onCustomizePermissions,
}: DefaultPermissionsViewProps) {
  const { t } = useLingui();
  return (
    <div className="flex flex-col">
      <div className="mb-8 flex flex-col items-center text-center">
        <div className="bg-primary/5 mb-4 flex h-14 w-14 items-center justify-center rounded-full">
          <CheckCircle2 className="text-primary h-7 w-7" />
        </div>
        <h3 className="text-foreground mb-2 text-lg font-semibold">
          {t`Default permissions active`}
        </h3>
        <p className="text-muted-foreground max-w-xs text-sm leading-relaxed">
          {t`All items are viewable by default. Customize permissions to enable downloads or restrict access to specific items.`}
        </p>
      </div>

      <div className="bg-muted/30 mb-6 space-y-3 rounded-lg border p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="bg-primary/10 flex h-8 w-8 items-center justify-center rounded-md">
              <Eye className="text-primary h-4 w-4" />
            </div>
            <div>
              <p className="text-foreground text-sm font-medium">{t`View`}</p>
              <p className="text-muted-foreground text-xs">{t`Enabled`}</p>
            </div>
          </div>
          <div className="bg-primary/10 flex h-5 w-5 items-center justify-center rounded-full">
            <CheckCircle2 className="text-primary h-3.5 w-3.5" />
          </div>
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="bg-muted flex h-8 w-8 items-center justify-center rounded-md">
              <Download className="text-muted-foreground h-4 w-4" />
            </div>
            <div>
              <p className="text-foreground text-sm font-medium">{t`Download`}</p>
              <p className="text-muted-foreground text-xs">{t`Disabled`}</p>
            </div>
          </div>
          <div className="border-border bg-muted/50 flex h-5 w-5 items-center justify-center rounded-full border" />
        </div>
      </div>

      <Button
        onClick={onCustomizePermissions}
        icon={<Settings className="h-4 w-4" />}
        text={t`Customize permissions`}
        className="w-fit"
      />

      <RoomNewFilesPolicyPanel
        key={linkId}
        linkId={linkId}
        organizationSlug={organizationSlug}
        className="my-6"
      />
    </div>
  );
}
