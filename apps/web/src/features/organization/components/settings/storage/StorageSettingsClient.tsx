/* @license Enterprise */

"use client";

import { useCallback, useEffect, useRef } from "react";
import { useParams } from "next/navigation";
import { Trans, useLingui } from "@lingui/react/macro";
import { useQueryClient } from "@tanstack/react-query";

import { PageLayout, ScaffoldContainer } from "@/components/layouts";
import { useOrg } from "@/features/organization";
import { ConnectedStorage } from "@/features/organization/components/settings/storage/ConnectedStorage/index";
import {
  invalidateOrgProfileQueries,
  invalidateStorageLogs,
} from "@/lib/query/invalidation";

export function StorageSettingsClient() {
  const { t } = useLingui();
  const params = useParams();
  const organizationSlug = String(params["slug"]);
  const queryClient = useQueryClient();

  const { organization, isPending, refetch } = useOrg();

  // Follow-up storage-log invalidations outlive the callback; clear them on
  // unmount (and before rescheduling) so they cannot fire on a dead page.
  const refreshTimeouts = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(
    () => () => {
      for (const id of refreshTimeouts.current) clearTimeout(id);
      refreshTimeouts.current = [];
    },
    [],
  );

  const refreshOrg = useCallback(async () => {
    await Promise.all([
      invalidateOrgProfileQueries(organizationSlug),
      invalidateStorageLogs(organizationSlug),
      // Sanitized org metadata never changes for storage edits: the gated
      // connection query is the only source the card reads.
      queryClient.invalidateQueries({ queryKey: ["org-storage-meta"] }),
    ]);
    await refetch();
    for (const id of refreshTimeouts.current) clearTimeout(id);
    refreshTimeouts.current = [5000, 15000].map((delay) =>
      setTimeout(() => {
        void invalidateStorageLogs(organizationSlug);
      }, delay),
    );
  }, [organizationSlug, queryClient, refetch]);

  return (
    <PageLayout
      title={t`Storage`}
      subtitle={t`Store files in your own bucket. We never scan or import existing objects, we only touch what Hvelv writes.`}
      scaffoldSectionClassName="w-full pt-2 pb-6"
      size="small"
    >
      <ScaffoldContainer size="small">
        {organization ? (
          <ConnectedStorage
            key={organization.metadata ?? "__disconnected__"}
            organizationId={organization.id}
            organizationSlug={organizationSlug}
            organizationMetadata={organization.metadata}
            onUpdated={refreshOrg}
            isLoading={isPending}
          />
        ) : (
          <div className="text-muted-foreground text-sm">
            <Trans>Organization not found.</Trans>
          </div>
        )}
      </ScaffoldContainer>
    </PageLayout>
  );
}
