"use client";

import { useCallback, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import type { PermissionFlags } from "@/features/sharing/components/doc-perms/components/ViewDownloadToggles";
import { normalizePerms } from "@/features/sharing/shared/permissions/permToggles.ts";
import { updateLinkPermissions } from "@/lib/actions/linkPerms";
import { invalidateOrgLinks } from "@/lib/query/invalidation";

import { useGroupActions } from "../../../hooks/access/useGroupActions";

export function usePermSaves(
  documentId: string,
  organizationId: string,
  refetch: () => unknown,
  organizationSlug: string,
) {
  const { t } = useLingui();
  const [savingLinkId, setSavingLinkId] = useState<string | null>(null);
  const [savingGroupId, setSavingGroupId] = useState<string | null>(null);
  const { savePermissions: saveGroupPermissions } = useGroupActions({
    organizationSlug,
    organizationId,
  });

  const saveLinkPermission = useCallback(
    async (linkId: string, flags: PermissionFlags) => {
      setSavingLinkId(linkId);
      try {
        const stored = normalizePerms(flags.canView, flags.canDownload);
        const result = await updateLinkPermissions({
          organizationId,
          linkId,
          permissions: [
            {
              documentId,
              ...stored,
            },
          ],
        });
        if (!result.success) {
          throw new Error(result.error);
        }
        await refetch();
        await invalidateOrgLinks(organizationSlug);
        toast.success(t`Link permissions updated`);
      } catch (error) {
        console.error(error);
        toast.error(
          error instanceof Error
            ? error.message
            : t`Failed to update link permissions`,
        );
        await refetch();
      } finally {
        setSavingLinkId(null);
      }
    },
    [documentId, organizationId, organizationSlug, refetch, t],
  );

  const saveGroupPermission = useCallback(
    async (groupId: string, flags: PermissionFlags) => {
      setSavingGroupId(groupId);
      try {
        const stored = normalizePerms(flags.canView, flags.canDownload);
        const result = await saveGroupPermissions({
          groupId,
          permissions: [
            {
              documentId,
              ...stored,
            },
          ],
        });
        if (!result.success) {
          throw new Error(result.error);
        }
        await refetch();
        toast.success(t`Group permissions updated`);
      } catch (error) {
        console.error(error);
        toast.error(
          error instanceof Error
            ? error.message
            : t`Failed to update group permissions`,
        );
        await refetch();
      } finally {
        setSavingGroupId(null);
      }
    },
    [documentId, saveGroupPermissions, refetch, t],
  );

  return {
    savingLinkId,
    savingGroupId,
    saveLinkPermission,
    saveGroupPermission,
  };
}
