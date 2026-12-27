"use client";

import Link from "next/link";
import { useLingui } from "@lingui/react/macro";

import { DropdownSelect } from "@/components/common/forms/DropdownSelect";
import { FileRequestDestination } from "@/features/links/components/fields/FileRequestTargetSection";
import { useFileRequestDestination } from "@/features/links/components/hooks/useFileRequestDestination";
import { orgSettingsUrl } from "@/lib/utils/routes/settingsRoutes";

interface BulkLinksDefaultsStepProps {
  hasPresets: boolean;
  presetOptions: Array<{ value: string; label: string }>;
  presetId: string;
  onSelectPreset: (value: string) => void;
  organizationSlug: string;
  fileRequestMode: boolean;
  fileRequestDestination: ReturnType<typeof useFileRequestDestination>;
}

export function BulkLinksDefaultsStep({
  hasPresets,
  presetOptions,
  presetId,
  onSelectPreset,
  organizationSlug,
  fileRequestMode,
  fileRequestDestination,
}: BulkLinksDefaultsStepProps) {
  const { t } = useLingui();

  return (
    <div className="flex flex-col gap-4">
      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <label className="text-sm font-medium">
            {hasPresets ? t`Link preset (optional)` : t`Link settings`}
          </label>
          <Link
            href={orgSettingsUrl(organizationSlug, "linkpreset")}
            className="text-primary hover:text-primary/80 text-xs underline"
          >
            {t`Manage presets`}
          </Link>
        </div>
        <p className="text-muted-foreground mb-2 text-xs">
          {hasPresets
            ? t`Rows inherit settings and tags from the selected preset, or default link settings if none is chosen.`
            : t`No presets yet - rows will use the same default settings as single link creation.`}
        </p>
        {hasPresets ? (
          <DropdownSelect
            value={presetId || null}
            options={presetOptions}
            onValueChange={(v) => onSelectPreset(v ?? "")}
            placeholder={t`Select a preset (optional)`}
          />
        ) : (
          <div className="bg-muted/40 text-muted-foreground rounded-md border px-3 py-2 text-sm">
            {t`Create presets in settings to reuse security settings across bulk imports.`}
          </div>
        )}
      </div>
      {fileRequestMode ? (
        <FileRequestDestination
          destinationMode={fileRequestDestination.mode}
          onDestinationModeChange={fileRequestDestination.onModeChange}
          orgFolderId={fileRequestDestination.orgFolderId}
          onOrgFolderIdChange={fileRequestDestination.onOrgFolderIdChange}
          orgFolderTree={fileRequestDestination.orgFolders}
          datarooms={fileRequestDestination.datarooms}
          selectedDataRoomId={fileRequestDestination.dataRoomId}
          onSelectedDataRoomIdChange={fileRequestDestination.onDataRoomChange}
          dataRoomFolderId={fileRequestDestination.dataRoomFolderId}
          onDrFolderIdChange={fileRequestDestination.onDrFolderIdChange}
          dataRoomFolders={fileRequestDestination.dataRoomFolders}
        />
      ) : null}
    </div>
  );
}
