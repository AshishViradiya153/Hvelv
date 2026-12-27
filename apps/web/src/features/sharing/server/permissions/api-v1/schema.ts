import "server-only";

import { z } from "zod";

import {
  documentIdSchema,
  folderIdSchema,
  nodeIdSchema,
} from "@hvelv/shared/lib/ids";

import type { LinkPermission } from "@/features/sharing/server/permissions/link-permissions.service";

export const linkPermissionSchema = z.object({
  documentId: documentIdSchema.nullable(),
  folderId: folderIdSchema.nullable(),
  nodeId: nodeIdSchema,
  canView: z.boolean(),
  canDownload: z.boolean(),
});

export function toLinkPermission(permission: LinkPermission) {
  return {
    documentId: permission.documentId,
    folderId: permission.folderId,
    nodeId: permission.nodeId,
    canView: permission.canView,
    canDownload: permission.canDownload,
  };
}
