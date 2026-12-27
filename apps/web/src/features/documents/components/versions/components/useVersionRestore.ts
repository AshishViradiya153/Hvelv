"use client";

import { useCallback, useMemo, useState } from "react";

import { useAdvancedGate } from "@/features/billing";
import type { DocVersion } from "@/features/content/server";
import { useOrg } from "@/features/organization";
import {
  invalidateOrgContent,
  invalidateOrgLinks,
  invalidateOrgUrls,
  invalidateRoomCaches,
} from "@/lib/query/invalidation";

interface VersionRestoreOptions {
  organizationSlug: string;
  documentId: string;
  versions: DocVersion[];
  detailPrimaryVersionNumber?: number | undefined;
}

export function useVersionRestore({
  organizationSlug,
  documentId,
  versions,
  detailPrimaryVersionNumber,
}: VersionRestoreOptions) {
  const { can } = useOrg();
  const canRestore = can("admin");
  const { guard: restoreGuard, LimitDialog: restoreUpgradeDialog } =
    useAdvancedGate(organizationSlug, "versionRestore");

  const [restoring, setRestoring] = useState<DocVersion | null>(null);

  const currentVersionNumber = useMemo(
    () =>
      detailPrimaryVersionNumber ??
      versions.find((version) => version.isPrimary)?.versionNumber ??
      0,
    [detailPrimaryVersionNumber, versions],
  );

  const openRestore = useCallback((version: DocVersion) => {
    setRestoring(version);
  }, []);

  const closeRestore = useCallback(() => {
    setRestoring(null);
  }, []);

  const onRestored = useCallback(
    async (data: { affectedRoomIds: string[] }) => {
      await Promise.all([
        // Whole document tree: detail, versions and version analytics.
        invalidateOrgUrls(`/api/v1/documents/${documentId}`, organizationSlug),
        invalidateOrgContent(organizationSlug),
        invalidateOrgLinks(organizationSlug),
        ...data.affectedRoomIds.map((roomId) =>
          invalidateRoomCaches(organizationSlug, roomId),
        ),
      ]);
    },
    [documentId, organizationSlug],
  );

  return {
    canRestore,
    restoreGuard,
    restoreUpgradeDialog,
    restoring,
    openRestore,
    closeRestore,
    currentVersionNumber,
    onRestored,
  };
}
