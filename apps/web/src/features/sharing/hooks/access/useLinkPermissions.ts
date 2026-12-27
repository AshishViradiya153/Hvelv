import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import {
  documentWithPermissionSchema,
  folderWithPermissionSchema,
  type DocumentWithPermission,
  type FolderWithPermission,
} from "@/features/sharing/shared/permissions/permTree.ts";
import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";
import { apiRoomLinkPermsUrl } from "@/lib/utils/routes/apiRoutes";

type LinkPermissionsOptions = OrgScope & {
  dataRoomId: string;
  linkId?: string | undefined;
  enabled?: boolean | undefined;
};

export interface LinkPermissions {
  folders: FolderWithPermission[];
  documents: DocumentWithPermission[];
  page?: number | undefined;
  perPage?: number | undefined;
}

const linkPermissionsSchema = z.object({
  folders: z.array(folderWithPermissionSchema),
  documents: z.array(documentWithPermissionSchema),
  page: z.number().optional(),
  perPage: z.number().optional(),
});

const EMPTY_FOLDERS: FolderWithPermission[] = [];
const EMPTY_DOCUMENTS: DocumentWithPermission[] = [];

export default function useLinkPermissions({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  dataRoomId,
  linkId,
  enabled = true,
}: LinkPermissionsOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const queryEnabled =
    enabled &&
    Boolean(organizationSlug || organizationId) &&
    dataRoomId &&
    linkId;

  const key = orgDataKey(
    queryEnabled
      ? apiRoomLinkPermsUrl(organizationSlug ?? "", dataRoomId, linkId)
      : null,
    organizationSlug,
    organizationId,
  );

  const { data, isPending, error, refetch } = useQuery({
    ...apiQueryOptions<LinkPermissions>(
      key,
      "hooks/query/useLinkPermissions:key",
      (url, init) =>
        fetcherSchema(
          url,
          z.object({ data: linkPermissionsSchema }).transform((v) => v.data),
          init,
        ),
    ),
  });

  return {
    folders: data?.folders ?? EMPTY_FOLDERS,
    documents: data?.documents ?? EMPTY_DOCUMENTS,
    isPending: Boolean(key) && isPending,
    error,
    refetch,
  };
}
