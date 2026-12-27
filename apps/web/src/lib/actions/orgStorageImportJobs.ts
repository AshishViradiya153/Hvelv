import "server-only";

import { z } from "zod";

import { db, eq, inArray, sql, type StorageImportJobStatus } from "@hvelv/db";
import { storageImportJob } from "@hvelv/db/schema";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
} from "@/features/auth/server/flows/actionMiddleware";
import { fromZodError } from "@/lib/api/errors";
import { auditImportCancelled } from "@/lib/audit/storageAudit";
import { andAll } from "@/lib/db/sqlPredicates";
import type {
  ImportDestination,
  ImportJobStats,
} from "@/lib/storage/import/types";

import {
  jobIdSchema,
  organizationScopeSchema,
} from "./orgStorageImportSchemas";

export const getStorageImportJob = withActionAuthAndOrg<
  z.infer<typeof jobIdSchema>,
  {
    id: string;
    status: StorageImportJobStatus;
    cancelled: boolean;
    errorMessage: string | null;
    stats: ImportJobStats | null;
    destination: ImportDestination;
  }
>(
  async (context, params) => {
    const parsed = jobIdSchema.safeParse(params);
    if (!parsed.success) {
      const { error } = fromZodError(parsed.error);
      return { success: false, error: error.message };
    }
    const organizationId = context.organization.id;
    const job = await db.query.storageImportJob.findFirst({
      where: { id: parsed.data.jobId, organizationId },
    });
    if (!job) return { success: false, error: "Import not found" };
    return {
      success: true,
      data: {
        id: job.id,
        status: job.status,
        cancelled: job.cancelled,
        errorMessage: job.errorMessage,
        stats: (job.stats as ImportJobStats | null) ?? null,
        destination: job.destination as ImportDestination,
      },
    };
  },
  { minRole: "admin" },
);

export const cancelStorageImport = withActionAuthAndOrg<
  z.infer<typeof jobIdSchema>,
  { jobId: string }
>(
  async (context, params): Promise<ActionOutcome<{ jobId: string }>> => {
    const parsed = jobIdSchema.safeParse(params);
    if (!parsed.success) {
      const { error } = fromZodError(parsed.error);
      return { success: false, error: error.message };
    }
    const organizationId = context.organization.id;
    const updated = await db
      .update(storageImportJob)
      .set({
        cancelled: true,
        // A running worker observes the flag and marks the job cancelled itself. A queued job has no worker to
        // observe it, so it would keep blocking the org's next import - move it out of the active set now.
        status: sql`CASE WHEN "status" = 'QUEUED' THEN 'CANCELLED' ELSE "status" END`,
        updatedAt: new Date(),
      })
      .where(
        andAll(
          eq(storageImportJob.id, parsed.data.jobId),
          eq(storageImportJob.organizationId, organizationId),
          // Only in-flight jobs are cancellable; terminal ones are left untouched.
          inArray(storageImportJob.status, ["QUEUED", "RUNNING"]),
        ),
      )
      .returning({ id: storageImportJob.id });
    if (!updated[0]) {
      const existing = await db.query.storageImportJob.findFirst({
        columns: { status: true },
        where: {
          id: parsed.data.jobId,
          organizationId,
        },
      });
      if (!existing) return { success: false, error: "Import not found" };
      return {
        success: false,
        error: "This import already finished and cannot be cancelled.",
      };
    }
    await auditImportCancelled({
      organizationId,
      user: context.user,
      jobId: parsed.data.jobId,
    });
    return { success: true, data: { jobId: parsed.data.jobId } };
  },
  { minRole: "admin" },
);

export const latestStorageImportJob = withActionAuthAndOrg<
  z.infer<typeof organizationScopeSchema>,
  {
    id: string;
    status: StorageImportJobStatus;
    errorMessage: string | null;
    stats: ImportJobStats | null;
    createdAt: string;
  } | null
>(
  async (context, params) => {
    const parsed = organizationScopeSchema.safeParse(params);
    if (!parsed.success) {
      const { error } = fromZodError(parsed.error);
      return { success: false, error: error.message };
    }
    const organizationId = context.organization.id;
    const job = await db.query.storageImportJob.findFirst({
      where: { organizationId },
      orderBy: { createdAt: "desc" },
    });
    if (!job) return { success: true, data: null };
    return {
      success: true,
      data: {
        id: job.id,
        status: job.status,
        errorMessage: job.errorMessage,
        stats: (job.stats as ImportJobStats | null) ?? null,
        createdAt: job.createdAt.toISOString(),
      },
    };
  },
  { minRole: "admin" },
);
