"use client";

import { useCallback, useState } from "react";
import dynamic from "next/dynamic";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@hvelv/ui/components/dropdownMenu";
import { ChevronDown } from "@hvelv/ui/components/icons";
import { Kbd, KbdGroup } from "@hvelv/ui/components/kbd";
import { useKeyboardShortcut } from "@hvelv/ui/hooks/useKeyboardShortcut";

import type { AdvancedGate } from "@/features/billing";
import type { AgreementOption } from "@/features/content";
import { useRoom } from "@/features/datarooms";
import {
  CsvImportMenuItem,
  useCsvImportShortcut,
} from "@/features/links/components/shortcuts/link-shortcuts";
import { createLinkKey } from "@/features/links/components/shortcuts/linkShortcutKeys";

const BulkLinksSheet = dynamic(
  () =>
    import("@/features/links/components/bulk/BulkLinksSheet").then((m) => ({
      default: m.BulkLinksSheet,
    })),
  { ssr: false },
);

const CreateLinkSheet = dynamic(
  () =>
    import("./CreateLinkSheet").then((m) => ({ default: m.CreateLinkSheet })),
  {
    ssr: false,
  },
);

interface CreateLinkButtonProps {
  documentId?: string | undefined;
  dataRoomId?: string | undefined;
  organizationSlug: string;
  organizationId: string;
  linkPresets: Array<{ id: string; name: string; isDefault: boolean }>;
  agreements: AgreementOption[];
  groupId?: string | undefined;
  documentType?: string | null | undefined;
  documentDownloadOnly?: boolean | undefined;
  documentViewOrientation?: "HORIZONTAL" | "VERTICAL" | undefined;
  resourceName?: string | undefined;
  advGate?: AdvancedGate | undefined;
  disabled?: boolean | undefined;
}

export function CreateLinkButton({
  documentId,
  dataRoomId,
  organizationSlug,
  organizationId,
  linkPresets,
  agreements,
  groupId,
  documentType,
  documentDownloadOnly = false,
  documentViewOrientation = "HORIZONTAL",
  resourceName,
  advGate,
  disabled = false,
}: CreateLinkButtonProps) {
  const { t } = useLingui();
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [isBulkOpen, setBulkOpen] = useState(false);

  const { dataroom } = useRoom({
    organizationSlug,
    dataroomId: dataRoomId ?? "",
    enabled: Boolean(dataRoomId),
  });
  const resolvedResourceName = resourceName ?? dataroom?.name ?? t`Document`;
  const showBulkImport = Boolean(documentId || dataRoomId);

  const handleCreateLink = useCallback(() => {
    if (disabled) return;
    setBulkOpen(false);
    setIsSheetOpen(true);
  }, [disabled]);

  const handleBulkImport = useCallback(() => {
    if (disabled) return;
    setIsSheetOpen(false);
    setBulkOpen(true);
  }, [disabled]);

  useKeyboardShortcut(createLinkKey(groupId), handleCreateLink, {
    priority: 1,
  });
  useCsvImportShortcut(handleBulkImport, {
    groupId,
    enabled: showBulkImport,
  });

  const buttonText = groupId ? t`Create group link` : t`Create link`;

  const shortcutKbd = (
    <KbdGroup>
      <Kbd>{groupId ? "G" : "C"}</Kbd>
    </KbdGroup>
  );

  return (
    <>
      <div className="flex items-center gap-1.5 sm:gap-2">
        {showBulkImport ? (
          <div className="inline-flex items-stretch rounded-md shadow-xs [&_button]:shadow-none">
            <Button
              text={buttonText}
              onClick={handleCreateLink}
              shortcut={shortcutKbd}
              disabled={disabled}
              className="rounded-r-none border-r-0"
              innerClassName="rounded-r-none"
            />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="default"
                  size="icon"
                  className="border-primary-foreground/25 rounded-l-none border-l"
                  innerClassName="rounded-l-none"
                  aria-label={t`More create link options`}
                  tooltip={t`More create link options`}
                  icon={<ChevronDown className="h-4 w-4" />}
                />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-64">
                <CsvImportMenuItem
                  groupId={groupId}
                  onSelect={handleBulkImport}
                />
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ) : (
          <Button
            text={buttonText}
            onClick={handleCreateLink}
            shortcut={shortcutKbd}
            disabled={disabled}
          />
        )}
      </div>
      <CreateLinkSheet
        isOpen={isSheetOpen}
        onClose={() => setIsSheetOpen(false)}
        onSuccess={() => {
          setIsSheetOpen(false);
        }}
        documentId={documentId}
        dataRoomId={dataRoomId}
        organizationSlug={organizationSlug}
        organizationId={organizationId}
        linkPresets={linkPresets}
        agreements={agreements}
        groupId={groupId}
        viewOrientation={documentViewOrientation}
        documentType={documentType}
        documentDownloadOnly={documentDownloadOnly}
        advGate={advGate}
      />
      {showBulkImport && (
        <BulkLinksSheet
          isOpen={isBulkOpen}
          onOpenChange={setBulkOpen}
          organizationId={organizationId}
          organizationSlug={organizationSlug}
          resourceName={resolvedResourceName}
          documentId={documentId}
          dataRoomId={dataRoomId}
          groupId={groupId}
          documentDownloadOnly={documentDownloadOnly}
          documentType={documentType}
          linkPresets={linkPresets}
        />
      )}
    </>
  );
}
