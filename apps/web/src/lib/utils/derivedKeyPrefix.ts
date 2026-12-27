import type { StorageTarget } from "@hvelv/object-storage";

import { defined } from "@/lib/defined";
import { buildOrgObjectKey } from "@/lib/storage/s3Key";
import { isAwsRegionString } from "@/lib/utils/awsRegion";

export function derivedKeyPrefix(args: {
  originalFilePath: string | null | undefined;
  organizationId: string;
  documentId: string;
  target?: StorageTarget | undefined;
}): string {
  const { originalFilePath, organizationId, documentId } = args;
  if (!originalFilePath || originalFilePath.includes("://")) {
    return args.target
      ? buildOrgObjectKey({
          organizationId,
          organizationMetadata: null,
          target: args.target,
          tail: `documents/${documentId}`,
        }).key
      : `${organizationId}/documents/${documentId}`;
  }
  const parts = originalFilePath.split("/").filter(Boolean);
  if (parts.length < 2) {
    return `${organizationId}/documents/${documentId}`;
  }
  const first = defined(parts[0]);
  if (isAwsRegionString(first)) {
    if (parts.length >= 3 && parts[1] === organizationId) {
      return parts.slice(0, -1).join("/");
    }
    return `${organizationId}/documents/${documentId}`;
  }
  if (parts[0] === organizationId && parts.length >= 3) {
    return parts.slice(0, -1).join("/");
  }
  return `${organizationId}/documents/${documentId}`;
}
