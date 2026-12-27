"use client";

import { useContext, type ReactNode } from "react";
import { useLingui } from "@lingui/react/macro";

import { FileArchive, Link2, NotionIcon } from "@hvelv/ui/components/icons";
import { Kbd, KbdGroup } from "@hvelv/ui/components/kbd";
import { useKeyboardShortcut } from "@hvelv/ui/hooks/useKeyboardShortcut";

import { ActionSplitButton } from "@/components/common/ActionSplitButton";
import { RichMenuItem } from "@/components/common/RichMenuItem";
import { LazyLinkDialog } from "@/components/link/lazyLinkDialog";
import { LazyNotionDialog } from "@/components/notion/lazyNotionDialog";
import { ActivateUppyContext } from "@/components/providers/ActivateUppyContext";
import { useAddPageDialog } from "@/components/useAddPageDialog";
import { lockIcon, PowerIcon, useAdvancedGate } from "@/features/billing";
import { AutoUnzipModal } from "@/features/content/components/upload/AutoUnzipModal";
import { useAutoUnzip } from "@/features/content/components/upload/AutoUnzipModal/useAutoUnzip";
import { UploadGlyph } from "@/features/content/components/upload/UploadSplitButtonLoading";
import { setSectionInsertIntent } from "@/features/content/shared/tables/params/sectionIntent.ts";
import {
  ImportFromS3MenuItem,
  ImportWizard,
  useOpenImportFromS3,
} from "@/features/documents";
import { useOrgIdentity } from "@/features/organization";
import { useUppy } from "@/hooks/upload/uppyContext";
import type { ImportDestinationMode } from "@/lib/storage/import/types";

export interface UploadSplitButtonProps {
  className?: string | undefined;
  variant?:
    | "default"
    | "destructive"
    | "outline"
    | "secondary"
    | "ghost"
    | "link"
    | undefined;
  size?: "default" | "sm" | "lg" | "icon" | undefined;
  showShortcut?: boolean | undefined;
  showText?: boolean | undefined;
  guard?: ((onAllow: () => void) => void) | undefined;
  dataReady?: boolean | undefined;
  atCapacity?: boolean | undefined;
  LimitDialog?: ReactNode | undefined;
  organizationSlug: string;
  folderId?: string | null | undefined;
  dataRoomId?: string | null | undefined;
  showAutoUnzip?: boolean | undefined;
}

export const UploadSplitButton = ({
  className,
  variant = "default",
  size = "sm",
  showShortcut = true,
  showText = true,
  guard,
  dataReady = true,
  atCapacity = false,
  LimitDialog,
  organizationSlug,
  folderId,
  dataRoomId,
  showAutoUnzip = true,
}: UploadSplitButtonProps) => {
  const { t } = useLingui();
  const { openUploadModal } = useUppy();
  const activate = useContext(ActivateUppyContext);
  const { organizationId } = useOrgIdentity();
  const {
    canImport,
    hasGrant,
    organization,
    openImport,
    wizardOpen,
    setWizardOpen,
  } = useOpenImportFromS3(organizationSlug);
  const resolvedImportMode: ImportDestinationMode = dataRoomId
    ? "existing_room"
    : "library";
  const advGate = useAdvancedGate(organizationSlug, "autoUnzip");
  const unzip = useAutoUnzip({
    organizationSlug,
    folderId,
    dataRoomId,
  });
  const notion = useAddPageDialog({
    organizationSlug,
    organizationId: organizationId ?? "",
    folderId,
    dataRoomId,
  });
  const linkDoc = useAddPageDialog({
    organizationSlug,
    organizationId: organizationId ?? "",
    folderId,
    dataRoomId,
  });

  const handleUpload = () => {
    const open = () => {
      setSectionInsertIntent(null);
      activate();
      openUploadModal();
    };
    if (guard) {
      guard(open);
      return;
    }
    open();
  };

  // Every create entry (menu items and shortcuts alike) passes the same
  // capacity guard as the primary button, so at-capacity users see the
  // upgrade dialog before filling forms that will be rejected.
  const guardedOpen = (open: () => void) => {
    if (guard) {
      guard(open);
      return;
    }
    open();
  };

  const handleAutoUnzip = () => {
    if (!advGate.dataReady) return;
    advGate.feature("autoUnzip").guard(() => guardedOpen(unzip.openModal));
  };

  useKeyboardShortcut("u", handleUpload, {
    priority: 1,
    enabled: dataReady,
  });

  useKeyboardShortcut("n", () => guardedOpen(notion.openModal), {
    priority: 1,
    enabled: dataReady && showAutoUnzip,
  });

  useKeyboardShortcut("l", () => guardedOpen(linkDoc.openModal), {
    priority: 1,
    enabled: dataReady && showAutoUnzip,
  });

  useKeyboardShortcut("z", handleAutoUnzip, {
    priority: 1,
    enabled: dataReady && showAutoUnzip && advGate.dataReady,
  });

  useKeyboardShortcut("s", () => guardedOpen(openImport), {
    priority: 1,
    enabled: dataReady && showAutoUnzip && canImport,
  });

  return (
    <>
      <ActionSplitButton
        variant={variant}
        size={size}
        disabled={!dataReady}
        className={className}
        showMenu={showAutoUnzip}
        menuAriaLabel={t`More upload options`}
        primary={{
          onClick: handleUpload,
          icon: lockIcon(atCapacity, <UploadGlyph />),
          text: showText && size !== "icon" ? t`Upload` : undefined,
          shortcut: showShortcut ? (
            <KbdGroup>
              <Kbd>U</Kbd>
            </KbdGroup>
          ) : undefined,
        }}
        menuContent={
          <>
            <RichMenuItem
              icon={lockIcon(atCapacity, <NotionIcon />)}
              title={t`Add Notion Page`}
              description={t`Link a public Notion page`}
              onSelect={() => guardedOpen(notion.openModal)}
              right={<Kbd>N</Kbd>}
            />
            <RichMenuItem
              icon={lockIcon(atCapacity, <Link2 />)}
              title={t`Add Link`}
              description={t`Share an external web link with tracking`}
              onSelect={() => guardedOpen(linkDoc.openModal)}
              right={<Kbd>L</Kbd>}
            />
            <RichMenuItem
              icon={<FileArchive />}
              title={t`Upload auto-unzip`}
              description={t`Extract a ZIP archive into files and folders`}
              disabled={!advGate.dataReady}
              onSelect={handleAutoUnzip}
              right={
                <>
                  {advGate.feature("autoUnzip").locked && (
                    <PowerIcon className="text-primary! size-4!" />
                  )}
                  <Kbd>Z</Kbd>
                </>
              }
            />
            {canImport ? (
              <ImportFromS3MenuItem
                hasGrant={hasGrant}
                context={dataRoomId ? "existing_room" : "library"}
                onSelect={() => guardedOpen(openImport)}
              />
            ) : null}
          </>
        }
      />
      {LimitDialog}
      {advGate.LimitDialog}
      <AutoUnzipModal unzip={unzip} />
      {notion.isOpen ? <LazyNotionDialog {...notion.dialogProps} /> : null}
      {linkDoc.isOpen ? <LazyLinkDialog {...linkDoc.dialogProps} /> : null}
      {canImport && organization ? (
        <ImportWizard
          open={wizardOpen}
          onOpenChange={setWizardOpen}
          organizationId={organization.id}
          organizationSlug={organizationSlug}
          defaultMode={resolvedImportMode}
          defaultExistingRoomId={dataRoomId}
          lockedDestination
          targetFolderId={folderId}
        />
      ) : null}
    </>
  );
};
