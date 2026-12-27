"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import { FileCsv } from "@hvelv/ui/components/icons";
import { Kbd, KbdGroup } from "@hvelv/ui/components/kbd";
import { useKeyboardShortcut } from "@hvelv/ui/hooks/useKeyboardShortcut";

import { RichMenuItem } from "@/components/common/RichMenuItem";
import { useIsApplePlatform } from "@/lib/utils/platform";

import { csvImportKbdText, csvImportKeys } from "./linkShortcutKeys";

function CsvImportShortcut({ groupId }: { groupId?: string | undefined }) {
  const isApple = useIsApplePlatform();

  return (
    <KbdGroup>
      <Kbd>{csvImportKbdText(groupId, isApple)}</Kbd>
    </KbdGroup>
  );
}

export function CsvImportMenuItem({
  groupId,
  onSelect,
  label,
}: {
  groupId?: string | undefined;
  onSelect: () => void;
  label?: string | undefined;
}) {
  const { t } = useLingui();

  return (
    <RichMenuItem
      icon={<FileCsv />}
      title={label ?? t`Import from CSV`}
      description={t`Create links in bulk from a spreadsheet`}
      onSelect={onSelect}
      right={<CsvImportShortcut groupId={groupId} />}
    />
  );
}

export function useCsvImportShortcut(
  onImport: () => void,
  options?: { groupId?: string | undefined; enabled?: boolean | undefined },
) {
  const isApple = useIsApplePlatform();
  const keys = useMemo(
    () => csvImportKeys(options?.groupId, isApple),
    [options?.groupId, isApple],
  );

  useKeyboardShortcut(keys, onImport, {
    priority: 1,
    enabled: options?.enabled ?? true,
  });
}
