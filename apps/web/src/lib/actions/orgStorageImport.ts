/* @license Enterprise */

"use server";

import { ListObjectsV2Command } from "@aws-sdk/client-s3";
import { idempotencyKeys, tasks } from "@trigger.dev/sdk/v3";
import { z } from "zod";

import { db, eq, sql } from "@hvelv/db";
import { storageImportJob } from "@hvelv/db/schema";
import { parseCustomerStorage } from "@hvelv/object-storage";
import { organizationIdSchema } from "@hvelv/shared/lib/ids";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
} from "@/features/auth/server/flows/actionMiddleware";
import {
  assertCap,
  runPlanAssert,
} from "@/features/billing/server/assertPlanLimit";
import { invalidateCaches } from "@/features/organization/server/invalidateCaches";
import { mutateOrgMetadata } from "@/features/organization/server/mutateOrgMetadata";
import { fromZodError } from "@/lib/api/errors";
import { getOrgMetadata } from "@/lib/api/organizationLookup";
import {
  auditImportStarted,
  auditScanEnabled,
  auditScanRevoked,
} from "@/lib/audit/storageAudit";
import { andAll } from "@/lib/db/sqlPredicates";
import { defined } from "@/lib/defined";
import {
  parseImportGrant,
  serializeImportGrant,
} from "@/lib/storage/import/grant";
import {
  cancelActiveImportJobs,
  failStaleImportJobs,
  patchImportJob,
  seedImportStats,
} from "@/lib/storage/import/jobState";
import { listPrefixPage } from "@/lib/storage/import/listPrefix";
import {
  compactSelection,
  isKeyUnderAnyPrefix,
  isKeyUnderPrefix,
  isValidScanPrefix,
  normalizeScanPrefix,
  requireWholeBucketAck,
} from "@/lib/storage/import/prefixes";
import {
  STORAGE_IMPORT_META_KEY,
  type ImportSelection,
  type ImportSelectionEntry,
} from "@/lib/storage/import/types";
import { orgStoragePrefix } from "@/lib/storage/keyPrefix";
import { getOrgS3 } from "@/lib/storage/s3Client";
import { importFromS3 } from "@/lib/trigger/importFromS3.task";
import { triggerRegionFromOrg } from "@/lib/trigger/utils/status";

import {
  cancelStorageImport as cancelStorageImportAction,
  getStorageImportJob as getStorageImportJobAction,
  latestStorageImportJob as latestStorageImportJobAction,
} from "./orgStorageImportJobs";
import { organizationScopeSchema } from "./orgStorageImportSchemas";

function customerOrError(metadata: string | null | undefined) {
  const customer = parseCustomerStorage(metadata);
  if (!customer) {
    return {
      error: "Connect your bucket first. Import works on the connected bucket.",
    } as const;
  }
  return { customer } as const;
}

async function probeScanPrefixes(args: {
  organizationId: string;
  metadata: string | null;
  prefixes: string[];
}): Promise<{ ok: true } | { ok: false; message: string }> {
  const orgS3 = await getOrgS3(args.organizationId, undefined, {
    orgMetadata: args.metadata,
  });
  const results = await Promise.all(
    args.prefixes.map(async (prefix) => {
      try {
        await orgS3.client.send(
          new ListObjectsV2Command({
            Bucket: orgS3.config.bucket,
            Prefix: prefix,
            MaxKeys: 1,
          }),
        );
        return { ok: true as const };
      } catch {
        return {
          ok: false as const,
          message:
            prefix === ""
              ? "We couldn't list the bucket. Add ListBucket on the whole bucket (import policy), then try again."
              : `We couldn't list “${prefix}”. Add ListBucket + GetObject for that prefix, then try again.`,
        };
      }
    }),
  );
  for (const result of results) {
    if (!result.ok) return result;
  }
  return { ok: true };
}

const enableSchema = z.object({
  organizationId: organizationIdSchema,
  scanPrefixes: z.array(z.string()).min(1).max(20),
  /** Required when scanPrefixes includes `""`. */
  acknowledgeWholeBucket: z.boolean().optional(),
});

export const enableStorageImport = withActionAuthAndOrg<
  z.infer<typeof enableSchema>,
  { scanPrefixes: string[] }
>(
  async (
    context,
    params,
  ): Promise<ActionOutcome<{ scanPrefixes: string[] }>> => {
    const parsed = enableSchema.safeParse(params);
    if (!parsed.success) {
      const { error } = fromZodError(parsed.error);
      return { success: false, error: error.message };
    }

    const organizationId = context.organization.id;
    const prefixes = parsed.data.scanPrefixes.map(normalizeScanPrefix);
    if (prefixes.some((prefix) => !isValidScanPrefix(prefix))) {
      return {
        success: false,
        error: "Prefixes may only contain letters, numbers, _ - . and /",
      };
    }
    const wholeBucketError = requireWholeBucketAck(
      prefixes,
      parsed.data.acknowledgeWholeBucket,
    );
    if (wholeBucketError) {
      return { success: false, error: wholeBucketError };
    }

    const org = await getOrgMetadata(organizationId);
    if (!org) return { success: false, error: "Organization not found" };
    const connected = customerOrError(org.metadata);
    if ("error" in connected) return { success: false, error: connected.error };

    const probe = await probeScanPrefixes({
      organizationId,
      metadata: org.metadata,
      prefixes,
    });
    if (!probe.ok) return { success: false, error: probe.message };

    const grant = {
      v: 1 as const,
      enabled: true as const,
      scanPrefixes: prefixes,
      consentedAt: new Date().toISOString(),
      consentedByUserId: context.user.id,
    };
    const updated = await mutateOrgMetadata(organizationId, (metadata) => {
      metadata[STORAGE_IMPORT_META_KEY] = serializeImportGrant(grant);
    });
    if (!updated) {
      return { success: false, error: "Organization not found" };
    }
    try {
      await invalidateCaches(organizationId);
    } catch (error) {
      console.error("Failed to invalidate storage caches:", error);
    }
    try {
      await cancelActiveImportJobs({
        organizationId,
        reason: "Storage import access changed.",
      });
    } catch (error) {
      console.error("Failed to cancel storage import jobs:", error);
    }

    await auditScanEnabled({
      organizationId,
      user: context.user,
      credentialId: connected.customer.credentialId,
      details: {
        provider: connected.customer.provider ?? "aws_s3",
        bucket: connected.customer.bucket,
        region: connected.customer.region,
        keyPrefix: connected.customer.keyPrefix ?? "hvelv/",
        scanPrefixes: prefixes,
      },
    });

    return { success: true, data: { scanPrefixes: prefixes } };
  },
  { minRole: "admin" },
);

export const disableStorageImport = withActionAuthAndOrg<
  z.infer<typeof organizationScopeSchema>,
  { organizationId: string }
>(
  async (
    context,
    params,
  ): Promise<ActionOutcome<{ organizationId: string }>> => {
    const parsed = organizationScopeSchema.safeParse(params);
    if (!parsed.success) {
      const { error } = fromZodError(parsed.error);
      return { success: false, error: error.message };
    }
    const organizationId = context.organization.id;
    const org = await getOrgMetadata(organizationId);
    if (!org) return { success: false, error: "Organization not found" };
    const customer = parseCustomerStorage(org.metadata);
    const updated = await mutateOrgMetadata(organizationId, (metadata) => {
      delete metadata[STORAGE_IMPORT_META_KEY];
    });
    if (!updated) {
      return { success: false, error: "Organization not found" };
    }
    try {
      await invalidateCaches(organizationId);
    } catch (error) {
      console.error("Failed to invalidate storage caches:", error);
    }
    try {
      await cancelActiveImportJobs({
        organizationId,
        reason: "Storage import access was revoked.",
      });
    } catch (error) {
      console.error("Failed to cancel storage import jobs:", error);
    }

    await auditScanRevoked({
      organizationId,
      user: context.user,
      credentialId: customer?.credentialId,
      details: customer
        ? {
            provider: customer.provider ?? "aws_s3",
            bucket: customer.bucket,
            region: customer.region,
            keyPrefix: customer.keyPrefix ?? "hvelv/",
          }
        : undefined,
    });

    return { success: true, data: { organizationId } };
  },
  { minRole: "admin" },
);

const listSchema = z.object({
  organizationId: organizationIdSchema,
  prefix: z.string().optional(),
  continuationToken: z.string().optional(),
});

export const listStorageImportPrefix = withActionAuthAndOrg<
  z.infer<typeof listSchema>,
  {
    prefix: string;
    folders: Array<{ key: string; name: string }>;
    files: Array<{
      key: string;
      name: string;
      size: number;
      lastModified: string | null;
      imported: boolean;
    }>;
    nextToken: string | null;
  }
>(
  async (context, params) => {
    const parsed = listSchema.safeParse(params);
    if (!parsed.success) {
      const { error } = fromZodError(parsed.error);
      return { success: false, error: error.message };
    }
    const organizationId = context.organization.id;
    const orgMetadata = context.organization.metadata;
    const connected = customerOrError(orgMetadata);
    if ("error" in connected) return { success: false, error: connected.error };
    const grant = parseImportGrant(orgMetadata);
    if (!grant) {
      return {
        success: false,
        error: "Enable import in Storage settings first.",
      };
    }

    const writePrefix = orgStoragePrefix({
      organizationId,
      organizationMetadata: orgMetadata,
    });
    const requested = normalizeScanPrefix(parsed.data.prefix ?? "");
    if (requested && !isKeyUnderAnyPrefix(requested, grant.scanPrefixes)) {
      return {
        success: false,
        error: "That folder is outside the prefixes you allowed us to scan.",
      };
    }

    const atRoot = requested === "";
    const multipleRoots =
      grant.scanPrefixes.length > 1 && !grant.scanPrefixes.includes("");
    if (atRoot && multipleRoots) {
      return {
        success: true,
        data: {
          prefix: "",
          folders: grant.scanPrefixes.map((key) => ({
            key,
            name: key.replace(/\/+$/, "") || key,
          })),
          files: [],
          nextToken: null,
        },
      };
    }

    const listPrefix =
      atRoot && grant.scanPrefixes.length === 1 && grant.scanPrefixes[0] !== ""
        ? defined<string>(grant.scanPrefixes[0])
        : requested;

    const orgS3 = await getOrgS3(organizationId, undefined, {
      orgMetadata,
    });
    const page = await listPrefixPage({
      client: orgS3.client,
      bucket: connected.customer.bucket,
      prefix: listPrefix,
      continuationToken: parsed.data.continuationToken,
      hidePrefix: writePrefix,
    });

    const keys = page.files.map((file) => file.key);
    // Only hit the DB when this page has objects - folder-only navigations stay a
    // single S3 round-trip.
    const imported =
      keys.length === 0
        ? []
        : await db.query.storageImportedObject.findMany({
            columns: { sourceKey: true },
            where: {
              organizationId,
              bucket: connected.customer.bucket,
              endpoint: connected.customer.endpoint,
              sourceKey: { in: keys },
            },
          });
    const importedSet = new Set(imported.map((row) => row.sourceKey));

    return {
      success: true,
      data: {
        prefix: listPrefix,
        folders: page.folders.map((folder) => ({
          key: folder.key,
          name: folder.name,
        })),
        files: page.files.map((file) => ({
          key: file.key,
          name: file.name,
          size: file.size,
          lastModified: file.lastModified,
          imported: importedSet.has(file.key),
        })),
        nextToken: page.nextToken,
      },
    };
  },
  { minRole: "admin" },
);

const startSchema = z.object({
  organizationId: organizationIdSchema,
  items: z
    .array(
      z.object({
        type: z.enum(["prefix", "object"]),
        key: z.string().min(1).max(1024),
      }),
    )
    .min(1)
    .max(500),
  destination: z.object({
    mode: z.enum(["library", "one_room", "many_rooms", "existing_room"]),
    libraryVisible: z.boolean(),
    roomName: z.string().max(120).optional().nullable(),
    existingRoomId: z.string().optional().nullable(),
    manyRoomPrefixes: z.array(z.string()).max(50).optional(),
    targetFolderId: z.string().max(128).optional().nullable(),
  }),
});

export const startStorageImport = withActionAuthAndOrg<
  z.infer<typeof startSchema>,
  { jobId: string; active?: boolean | undefined }
>(
  async (
    context,
    params,
  ): Promise<
    ActionOutcome<{ jobId: string; active?: boolean | undefined }>
  > => {
    const parsed = startSchema.safeParse(params);
    if (!parsed.success) {
      const { error } = fromZodError(parsed.error);
      return { success: false, error: error.message };
    }
    const organizationId = context.organization.id;
    const org = await getOrgMetadata(organizationId);
    if (!org) return { success: false, error: "Organization not found" };
    const connected = customerOrError(org.metadata);
    if ("error" in connected) return { success: false, error: connected.error };
    const grant = parseImportGrant(org.metadata);
    if (!grant) {
      return {
        success: false,
        error: "Enable import in Storage settings first.",
      };
    }

    const granted = parsed.data.items.filter((item) =>
      isKeyUnderAnyPrefix(item.key, grant.scanPrefixes),
    );
    const items = compactSelection(granted) as ImportSelectionEntry[];
    if (items.length === 0) {
      return { success: false, error: "Select at least one folder or file." };
    }

    const destination = parsed.data.destination;
    const rawTarget = parsed.data.destination.targetFolderId;
    const targetFolderId =
      typeof rawTarget === "string" && rawTarget.trim() !== ""
        ? rawTarget.trim()
        : null;
    if (destination.mode === "existing_room") {
      const roomId = destination.existingRoomId;
      const room = roomId
        ? await db.query.dataRoom.findFirst({
            columns: { id: true },
            where: { id: roomId, organizationId, isArchived: false },
          })
        : undefined;
      if (!room) {
        return { success: false, error: "That dataroom was not found." };
      }
    }
    if (targetFolderId) {
      const target = await db.query.node.findFirst({
        columns: { id: true, dataRoomId: true },
        where: {
          RAW: (t) =>
            andAll(
              eq(t.id, targetFolderId),
              eq(t.organizationId, organizationId),
              eq(t.nodeType, "FOLDER"),
              eq(t.status, "active"),
            ),
        },
      });
      if (!target) {
        return { success: false, error: "That folder no longer exists." };
      }
      if (destination.mode === "library" && target.dataRoomId !== null) {
        return { success: false, error: "Choose a folder in All Documents." };
      }
      if (
        destination.mode === "existing_room" &&
        target.dataRoomId !== destination.existingRoomId
      ) {
        return {
          success: false,
          error: "Choose a folder in the selected dataroom.",
        };
      }
      if (
        destination.mode === "one_room" ||
        destination.mode === "many_rooms"
      ) {
        return {
          success: false,
          error: "A new dataroom cannot target an existing folder.",
        };
      }
    }
    destination.targetFolderId = targetFolderId;
    if (destination.mode === "one_room" && !destination.roomName?.trim()) {
      return { success: false, error: "Name the dataroom." };
    }
    if (destination.mode === "existing_room" && !destination.existingRoomId) {
      return { success: false, error: "Choose a dataroom." };
    }
    if (destination.mode === "many_rooms") {
      const requested = (destination.manyRoomPrefixes ?? []).map(
        normalizeScanPrefix,
      );
      if (
        requested.some((prefix) =>
          requested.some(
            (other) => other !== prefix && isKeyUnderPrefix(prefix, other),
          ),
        )
      ) {
        return {
          success: false,
          error: "Choose non-overlapping folders for the datarooms.",
        };
      }
      const prefixes = requested.filter((prefix) =>
        items.some((item) => item.type === "prefix" && item.key === prefix),
      );
      if (prefixes.length === 0) {
        return {
          success: false,
          error: "Select the folders that should each become a dataroom.",
        };
      }
      destination.manyRoomPrefixes = prefixes;
      const blocked = await runPlanAssert(() =>
        assertCap(organizationId, "datarooms", prefixes.length),
      );
      if (blocked) return blocked;
    }
    if (destination.mode === "one_room") {
      const blocked = await runPlanAssert(() =>
        assertCap(organizationId, "datarooms", 1),
      );
      if (blocked) return blocked;
    }

    // Auto-fail QUEUED/RUNNING jobs that stopped updating so they never block
    // the next import.
    await failStaleImportJobs({ organizationId });

    const selection: ImportSelection = {
      items,
      scanPrefixes: grant.scanPrefixes,
    };

    const dispatch = async (jobId: string) => {
      const region = triggerRegionFromOrg(org.metadata);
      await tasks.trigger<typeof importFromS3>(
        "import-from-s3",
        { jobId, organizationId },
        {
          tags: [`org:${organizationId}`, `import:${jobId}`],
          region,
          // One dispatch per import job: a double click or a retried request
          // must not run the import twice and duplicate every document.
          idempotencyKey: await idempotencyKeys.create(`import:${jobId}`),
        },
      );
    };

    // Serialize starts so the one-active-import guard is atomic under concurrency
    // (read-then-insert outside a lock could start two jobs at once).
    const started = await db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT id FROM "Organization" WHERE id = ${organizationId} FOR UPDATE`,
      );

      const active = await tx.query.storageImportJob.findFirst({
        columns: { id: true, status: true, cancelled: true },
        where: {
          organizationId,
          status: { in: ["QUEUED", "RUNNING"] },
        },
      });
      if (active) {
        return {
          active: true,
          jobId: active.id,
          jobStatus: active.status,
          cancelled: active.cancelled,
        } as const;
      }

      const [row] = await tx
        .insert(storageImportJob)
        .values({
          organizationId,
          createdById: context.user.id,
          status: "QUEUED",
          selection,
          destination,
          stats: seedImportStats(),
        })
        .returning({ id: storageImportJob.id });
      if (!row) return { active: true, jobId: null } as const;

      return { active: false, row } as const;
    });

    if (started.active) {
      if (!started.jobId) {
        return { success: false, error: "Could not start the import." };
      }
      if (started.cancelled) {
        return {
          success: false,
          error: "The previous import is still stopping. Try again shortly.",
        };
      }
      // A replay or a concurrent click adopts the running job instead of
      // reporting an error while its progress sheet is already available.
      if (started.jobStatus === "QUEUED") {
        try {
          await dispatch(started.jobId);
        } catch {
          await patchImportJob({
            jobId: started.jobId,
            organizationId,
            status: "FAILED",
            cancelled: true,
            expectedStatus: "QUEUED",
            errorMessage: "Could not start the import worker.",
            completed: true,
          });
          return {
            success: false,
            error: "Could not start the import worker.",
          };
        }
      }
      return {
        success: true,
        data: { jobId: started.jobId, active: true },
      };
    }
    const row = started.row;

    try {
      await dispatch(row.id);
    } catch {
      await patchImportJob({
        jobId: row.id,
        organizationId,
        status: "FAILED",
        cancelled: true,
        expectedStatus: "QUEUED",
        errorMessage: "Could not start the import worker.",
        completed: true,
      });
      return {
        success: false,
        error: "Could not start the import worker.",
      };
    }

    await auditImportStarted({
      organizationId,
      user: context.user,
      jobId: row.id,
      details: {
        provider: connected.customer.provider ?? "aws_s3",
        bucket: connected.customer.bucket,
        region: connected.customer.region,
        keyPrefix: connected.customer.keyPrefix ?? "hvelv/",
        mode: destination.mode,
        itemCount: items.length,
      },
    });

    return { success: true, data: { jobId: row.id } };
  },
  { minRole: "admin" },
);

// Local async wrappers: the implementations live in orgStorageImportJobs.
export async function getStorageImportJob(
  ...args: Parameters<typeof getStorageImportJobAction>
) {
  return getStorageImportJobAction(...args);
}

export async function cancelStorageImport(
  ...args: Parameters<typeof cancelStorageImportAction>
) {
  return cancelStorageImportAction(...args);
}

export async function latestStorageImportJob(
  ...args: Parameters<typeof latestStorageImportJobAction>
) {
  return latestStorageImportJobAction(...args);
}
