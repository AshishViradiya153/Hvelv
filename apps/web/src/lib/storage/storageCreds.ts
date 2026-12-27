import "server-only";

import { db } from "@hvelv/db";

import { parseOrgMetadata } from "@/features/organization/shared/utils/organizationMetadata";
import { decBound } from "@/lib/crypto/encrypt";

type Creds = { accessKeyId: string; secretAccessKey: string };

export async function getStorageCreds(args: {
  organizationId: string;
  credentialId: string;
  endpoint?: string | undefined;
  bucket?: string | undefined;
}): Promise<Creds | null> {
  const decrypt = (row: {
    accessKeyIdEncrypted: string;
    secretAccessKeyEncrypted: string;
  }): Creds => ({
    accessKeyId: decBound(row.accessKeyIdEncrypted, args.organizationId),
    secretAccessKey: decBound(
      row.secretAccessKeyEncrypted,
      args.organizationId,
    ),
  });

  const exact = await db.query.OrgStorageCredential.findFirst({
    columns: {
      accessKeyIdEncrypted: true,
      secretAccessKeyEncrypted: true,
    },
    where: { id: args.credentialId, organizationId: args.organizationId },
  });
  if (exact) return decrypt(exact);

  // Rotation dangles stamped targets. Fall back to current credential
  // ONLY when endpoint+bucket still match (new keys, same bucket) —
  // a destination change must keep failing loudly.
  if (!args.endpoint || !args.bucket) return null;
  const current = await db.query.OrgStorageCredential.findFirst({
    columns: {
      accessKeyIdEncrypted: true,
      secretAccessKeyEncrypted: true,
    },
    where: { organizationId: args.organizationId },
  });
  if (!current) return null;
  const org = await db.query.Organization.findFirst({
    columns: { metadata: true },
    where: { id: args.organizationId },
  });
  const meta = parseOrgMetadata(org?.metadata);
  const stored = meta["customerObjectStorage"];
  if (
    typeof stored !== "object" ||
    stored === null ||
    (stored as { endpoint?: unknown }).endpoint !== args.endpoint ||
    (stored as { bucket?: unknown }).bucket !== args.bucket
  ) {
    return null;
  }
  return decrypt(current);
}
