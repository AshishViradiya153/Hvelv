import "server-only";

import { S3 } from "@aws-sdk/client-s3";
import { z } from "zod";

import { db, eq, sql } from "@hvelv/db";
import {
  Organization,
  OrgStorageCredential,
  OrgSubscription,
} from "@hvelv/db/schema";
import { defaultPathStyle, parseCustomerStorage } from "@hvelv/object-storage";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { isBillingEnabled } from "@/features/billing/server/billingEnabled";
import { assertPrivateS3Write } from "@/features/billing/server/license";
import { cancelPrivateS3 } from "@/features/billing/server/subscriptions/stripe/privateS3/privateS3";
import { invalidateCaches } from "@/features/organization/server/invalidateCaches";
import {
  parseOrgMetadata,
  stringifyOrgMetadata,
} from "@/features/organization/shared/utils/organizationMetadata";
import { fromZodError } from "@/lib/api/errors";
import {
  auditConnect,
  auditDisconnect,
  auditRotate,
  auditUpdate,
} from "@/lib/audit/storageAudit";
import { encBound } from "@/lib/crypto/encrypt";
import { defined } from "@/lib/defined";
import { cancelActiveImportJobs } from "@/lib/storage/import/jobState";
import { STORAGE_IMPORT_META_KEY } from "@/lib/storage/import/types";
import { normalizePrefix } from "@/lib/storage/keyPrefix";
import { getStorageCreds } from "@/lib/storage/storageCreds";
import type { JsonObject } from "@/lib/types/jsonValue";

import {
  makeS3Client,
  probeStorage,
  storageEndpoint,
  unwrapTransitCreds,
} from "./orgStorageClient";
import { connectSchema, disconnectSchema } from "./orgStorageShared";

export const connectStorage = withActionAuthAndOrg<
  z.infer<typeof connectSchema>,
  {
    organizationId: string;
    /** Set when the destination changed: existing bytes were not moved. */
    warning?: string | undefined;
  }
>(
  async (
    context: OrgActionContext,
    params: z.infer<typeof connectSchema>,
  ): Promise<
    ActionOutcome<{
      organizationId: string;
    }>
  > => {
    const parsed = connectSchema.safeParse(params);
    if (!parsed.success) {
      const { error } = fromZodError(parsed.error);
      return { success: false, error: error.message };
    }
    let validated = parsed.data;
    const organizationId = context.organization.id;
    try {
      await assertPrivateS3Write(organizationId);
    } catch (error) {
      return {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Private S3 storage add-on is required to connect external storage.",
      };
    }
    const hasNewKeys =
      validated.accessKeyId.length > 0 || validated.secretAccessKey.length > 0;
    // Reject half a credential pair before attempting decryption: the envelope
    // error would otherwise hide the real mistake.
    if (hasNewKeys && !(validated.accessKeyId && validated.secretAccessKey)) {
      return {
        success: false,
        error: "Enter both Access key and Secret key to update credentials.",
      };
    }
    if (hasNewKeys) {
      const decoded = await unwrapTransitCreds(validated, context);
      if ("error" in decoded) {
        return { success: false, error: decoded.error };
      }
      validated = decoded;
    }
    const existingOrganization = await db.query.Organization.findFirst({
      columns: { id: true, metadata: true },
      where: { id: organizationId },
    });
    if (!existingOrganization) {
      return {
        success: false,
        error: "Organization not found or access denied",
      };
    }
    const credential = await db.query.OrgStorageCredential.findFirst({
      columns: { id: true },
      where: { organizationId },
    });
    if (!credential && !hasNewKeys) {
      return {
        success: false,
        error: "Access key and Secret key are required to connect.",
      };
    }
    let keys: {
      accessKeyId: string;
      secretAccessKey: string;
    };
    if (hasNewKeys) {
      keys = {
        accessKeyId: validated.accessKeyId,
        secretAccessKey: validated.secretAccessKey,
      };
    } else {
      const loaded = await getStorageCreds({
        organizationId,
        credentialId: defined(credential).id,
      });
      if (!loaded) {
        return {
          success: false,
          error:
            "Stored storage credentials could not be loaded. Rotate credentials to fix.",
        };
      }
      keys = loaded;
    }
    // Re-probe on any destination or credential change; never save unverified config.
    const customer = parseCustomerStorage(existingOrganization.metadata);
    // Compare canonical endpoints so an omitted AWS endpoint is not a change.
    const endpoint = storageEndpoint({
      provider: validated.provider,
      endpoint: validated.endpoint,
      region: validated.region,
    });
    const destinationChanged =
      !customer ||
      customer.bucket !== validated.bucket ||
      customer.endpoint !== (endpoint || null) ||
      customer.region !== validated.region ||
      customer.provider !== validated.provider ||
      normalizePrefix(customer.keyPrefix ?? "hvelv/") !==
        normalizePrefix(validated.keyPrefix) ||
      (customer.forcePathStyle ?? defaultPathStyle(validated.provider)) !==
        (validated.forcePathStyle ?? defaultPathStyle(validated.provider));
    if (hasNewKeys || destinationChanged) {
      let client: S3;
      try {
        client = await makeS3Client({
          provider: validated.provider,
          endpoint: validated.endpoint,
          bucket: validated.bucket,
          region: validated.region,
          forcePathStyle: validated.forcePathStyle,
          credentials: keys,
        });
      } catch {
        return {
          success: false,
          error:
            "This storage endpoint is not allowed (private/internal addresses are blocked).",
        };
      }
      const probe = await probeStorage({
        client,
        bucket: validated.bucket,
        organizationId,
        keyPrefix: validated.keyPrefix,
        provider: validated.provider,
        expectedRegion: validated.region,
      });
      if (!probe.ok) {
        return { success: false, error: probe.message };
      }
    }
    const last4 = hasNewKeys ? validated.accessKeyId.slice(-4) : undefined;

    const result = await db.transaction(async (tx) => {
      const { rows } = await tx.execute<{ metadata: string | null }>(
        sql`SELECT metadata FROM "Organization" WHERE id = ${organizationId} FOR UPDATE`,
      );
      const org = rows[0];
      if (!org) {
        return { error: "Organization not found or access denied" } as const;
      }

      let credentialId: string;
      if (hasNewKeys) {
        // Rotation = delete+insert (fresh id): fingerprints embed credentialId,
        // so processes drop the old bundle on metadata re-read, not TTL expiry.
        // Ciphertext is AAD-bound to the org (no transplant decryption).
        await tx
          .delete(OrgStorageCredential)
          .where(eq(OrgStorageCredential.organizationId, organizationId));
        const inserted = await tx
          .insert(OrgStorageCredential)
          .values({
            organizationId,
            accessKeyIdEncrypted: encBound(
              validated.accessKeyId,
              organizationId,
            ),
            secretAccessKeyEncrypted: encBound(
              validated.secretAccessKey,
              organizationId,
            ),
          })
          .returning({ id: OrgStorageCredential.id });
        credentialId = defined(inserted[0]).id;
      } else {
        // Re-read under the org lock: a concurrent disconnect may have removed
        // the credential after the pre-flight check.
        const current = await tx.query.OrgStorageCredential.findFirst({
          columns: { id: true },
          where: { organizationId },
        });
        if (!current) {
          return {
            error: "Access key and Secret key are required to connect.",
          } as const;
        }
        credentialId = current.id;
      }

      const existingMeta = parseOrgMetadata(org.metadata);
      const existingStorage = existingMeta["customerObjectStorage"];
      const existingLast4 =
        existingStorage !== null &&
        typeof existingStorage === "object" &&
        !Array.isArray(existingStorage) &&
        typeof existingStorage["accessKeyIdLast4"] === "string"
          ? existingStorage["accessKeyIdLast4"]
          : undefined;
      const customerObjectStorage: JsonObject = {
        v: 1,
        provider: validated.provider,
        endpoint,
        bucket: validated.bucket,
        region: validated.region,
        credentialId,
        forcePathStyle:
          validated.forcePathStyle ?? defaultPathStyle(validated.provider),
        keyPrefix: validated.keyPrefix,
      };
      const preservedLast4 = last4 ?? existingLast4;
      if (preservedLast4) {
        customerObjectStorage["accessKeyIdLast4"] = preservedLast4;
      }
      const nextMeta: JsonObject = {
        ...existingMeta,
        customerObjectStorage,
      };
      // A passed probe (new keys or changed destination) supersedes the
      // last background health verdict.
      if (hasNewKeys || destinationChanged) {
        delete nextMeta["storageHealth"];
      }
      if (destinationChanged) {
        clearCustomerStorageImport(nextMeta);
      }
      await tx
        .update(Organization)
        .set({ metadata: stringifyOrgMetadata(nextMeta) })
        .where(eq(Organization.id, organizationId));
      return { credentialId } as const;
    });
    if ("error" in result) {
      return { success: false, error: result.error };
    }
    const credentialId = result.credentialId;
    if (destinationChanged) {
      // Best-effort: the config is already committed, so a sweep failure must
      // not skip the audit row or report the whole update as failed.
      try {
        await cancelActiveImportJobs({
          organizationId,
          reason: "Storage destination changed; import cancelled.",
        });
      } catch (error) {
        console.error("Failed to cancel storage import jobs:", error);
      }
    }
    // Credentials or destination changed → bust the per-org TUS bundles (which
    // hold decrypted creds) and per-member org metadata caches immediately.
    try {
      await invalidateCaches(organizationId);
    } catch (error) {
      console.error("Failed to invalidate storage caches:", error);
    }
    const details = {
      provider: validated.provider,
      bucket: validated.bucket,
      region: validated.region,
      keyPrefix: validated.keyPrefix,
      ...(last4 ? { accessKeyIdLast4: last4 } : {}),
    };
    const wasConnected = Boolean(customer);
    const event = {
      organizationId,
      user: context.user,
      credentialId,
      details,
    };
    if (hasNewKeys) {
      await (wasConnected ? auditRotate(event) : auditConnect(event));
    } else if (destinationChanged) {
      await (wasConnected ? auditUpdate(event) : auditConnect(event));
    }
    // A destination change repoints config only — bytes stay where they
    // were. Versions created from now on are stamped with the new target;
    // older documents need their files copied over (same keys) by the org.
    let warning: string | undefined;
    if (destinationChanged) {
      try {
        const { rows } = await db.execute<{ count: number }>(
          sql`SELECT count(*)::int AS count FROM "document" WHERE "organizationId" = ${organizationId} AND "storageType" = 'S3_PATH'`,
        );
        const affected = rows[0]?.count ?? 0;
        if (affected > 0) {
          warning = `${affected} existing document(s) still reference your previous storage destination. Files are never moved — download/export and remove them before continuing, then upload again to your new bucket (ZIP upload keeps your folder structure).`;
        }
      } catch {
        warning = undefined;
      }
    }
    return {
      success: true,
      data: { organizationId, ...(warning ? { warning } : {}) },
    };
  },
  { minRole: "admin" },
);

function clearCustomerStorageImport(metadata: JsonObject): void {
  if (STORAGE_IMPORT_META_KEY in metadata) {
    delete metadata[STORAGE_IMPORT_META_KEY];
  }
}

export const disconnectStorage = withActionAuthAndOrg<
  z.infer<typeof disconnectSchema>,
  {
    organizationId: string;
  }
>(
  async (
    context: OrgActionContext,
    params: z.infer<typeof disconnectSchema>,
  ): Promise<
    ActionOutcome<{
      organizationId: string;
    }>
  > => {
    const parsed = disconnectSchema.safeParse(params);
    if (!parsed.success) {
      const { error } = fromZodError(parsed.error);
      return { success: false, error: error.message };
    }
    const organizationId = context.organization.id;
    // Stop billing when the org stops using its own bucket.
    if (isBillingEnabled()) {
      const sub = await db.query.OrgSubscription.findFirst({
        columns: { privateS3PriceId: true },
        where: { organizationId },
      });
      if (sub?.privateS3PriceId) await cancelPrivateS3(organizationId);
    }
    const removed = await db.transaction(async (tx) => {
      const { rows } = await tx.execute<{ metadata: string | null }>(
        sql`SELECT metadata FROM "Organization" WHERE id = ${organizationId} FOR UPDATE`,
      );
      const org = rows[0];
      if (!org) return null;

      const metadata = parseOrgMetadata(org.metadata);
      const customer = parseCustomerStorage(org.metadata);
      if ("customerObjectStorage" in metadata) {
        delete (metadata as Record<string, unknown>)["customerObjectStorage"];
      }
      if ("storageHealth" in metadata) {
        delete (metadata as Record<string, unknown>)["storageHealth"];
      }
      clearCustomerStorageImport(metadata);
      const credential = await tx.query.OrgStorageCredential.findFirst({
        columns: { id: true },
        where: { organizationId },
      });
      await tx
        .update(Organization)
        .set({ metadata: stringifyOrgMetadata(metadata) })
        .where(eq(Organization.id, organizationId));
      await tx
        .delete(OrgStorageCredential)
        .where(eq(OrgStorageCredential.organizationId, organizationId));
      // Disconnect ends grace; Hvelv never deletes the bucket.
      await tx
        .update(OrgSubscription)
        .set({
          privateS3GraceEndsAt: null,
          privateS3CancelAt: null,
          privateS3DisconnectedAt: new Date(),
        })
        .where(eq(OrgSubscription.organizationId, organizationId));
      return { customer, credentialId: credential?.id };
    });
    if (!removed) {
      return {
        success: false,
        error: "Organization not found or access denied",
      };
    }
    try {
      await cancelActiveImportJobs({
        organizationId,
        reason: "Storage disconnected; import cancelled.",
      });
    } catch (error) {
      console.error("Failed to cancel storage import jobs:", error);
    }
    // Storage config removed → bust TUS bundles (decrypted creds) and
    // per-member org metadata caches immediately.
    try {
      await invalidateCaches(organizationId);
    } catch (error) {
      console.error("Failed to invalidate storage caches:", error);
    }
    await auditDisconnect({
      organizationId,
      user: context.user,
      credentialId: removed.credentialId,
      details: removed.customer
        ? {
            provider: removed.customer.provider ?? "aws_s3",
            bucket: removed.customer.bucket,
            region: removed.customer.region,
            keyPrefix: removed.customer.keyPrefix ?? "hvelv/",
          }
        : undefined,
    });
    return { success: true, data: { organizationId } };
  },
  { minRole: "admin" },
);
