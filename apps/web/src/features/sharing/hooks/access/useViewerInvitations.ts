"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { viewerInvitationsPath } from "@/features/sharing/shared/invitations/apiPaths.ts";
import {
  viewerInvitationsResponseSchema,
  type ViewerInvitations,
} from "@/features/sharing/shared/invitations/clientTypes";
import { mapViewerInvitations } from "@/features/sharing/shared/invitations/recipients/mapRecipientRows.ts";
import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions, queryPending } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";

interface ViewerInvitationsOptions {
  organizationSlug?: string | undefined;
  organizationId?: string | undefined;
  viewerId: string;
  enabled?: boolean | undefined;
}

export default function useViewerInvitations({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  viewerId,
  enabled = true,
}: ViewerInvitationsOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const key = orgDataKey(
    enabled && (organizationSlug || organizationId) && viewerId
      ? viewerInvitationsPath(organizationSlug ?? "", viewerId)
      : null,
    organizationSlug,
    organizationId,
  );

  const { data, error, refetch } = useQuery({
    ...apiQueryOptions<ViewerInvitations>(
      key,
      "hooks/query/content/useViewerInvitations:key",
      (url, init) => fetcherSchema(url, viewerInvitationsResponseSchema, init),
    ),
  });

  const invitations = React.useMemo(
    () => mapViewerInvitations(data?.invitations ?? []),
    [data?.invitations],
  );

  return {
    invitations,
    isPending: queryPending(key, data, error),
    error,
    refetch,
  };
}
