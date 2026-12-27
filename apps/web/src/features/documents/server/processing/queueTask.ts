import "server-only";

import { tasks } from "@trigger.dev/sdk/v3";

import { db } from "@hvelv/db";

import { getOrgMetadata } from "@/lib/api/organizationLookup";
import { chunkArray } from "@/lib/async/mapWithConcurrency";
import { triggerRegionFromOrg } from "@/lib/trigger/utils/status";

export type TaskId =
  | "process-pdf-pages"
  | "convert-docs-to-pdf"
  | "process-video"
  | "process-audio"
  | "unzip-upload";

async function queueTask(args: {
  id: TaskId;
  versionId: string;
  label: string;
  region?: string | undefined;
}): Promise<boolean> {
  const { id, versionId, label, region } = args;
  console.warn(
    `[${label}] Queuing job for version: ${versionId}${
      region ? ` (region: ${region})` : ""
    }`,
  );

  const outcome = await queueTaskBatch({
    id,
    versionIds: [versionId],
    region,
  });
  if (outcome.failed.length > 0) return false;

  console.warn(`[${label}] Queued version ${versionId}`);
  return true;
}

/** One Trigger.dev call for many versions of the same task. */
const TRIGGER_BATCH_SIZE = 500;

export async function queueTaskBatch(args: {
  id: TaskId;
  versionIds: readonly string[];
  region?: string | undefined;
}): Promise<{ failed: string[] }> {
  const { id, versionIds, region } = args;
  const failed: string[] = [];

  for (const chunk of chunkArray(versionIds, TRIGGER_BATCH_SIZE)) {
    try {
      await tasks.batchTrigger(
        id,
        chunk.map((versionId) => ({
          payload: { documentVersionId: versionId },
          options: {
            tags: [`version:${versionId}`],
            ...(region ? { region } : {}),
          },
        })),
      );
    } catch (error) {
      console.error(`Failed to queue ${id} batch of ${chunk.length}:`, error);
      failed.push(...chunk);
    }
  }

  return { failed };
}

async function orgRegionFor(
  versionId: string,
): Promise<ReturnType<typeof triggerRegionFromOrg> | undefined> {
  try {
    const version = await db.query.DocumentVersion.findFirst({
      columns: {},
      where: { id: versionId },
      with: {
        document: {
          columns: {},
          with: {
            Organization: {
              columns: { metadata: true },
            },
          },
        },
      },
    });

    return triggerRegionFromOrg(
      version?.document.Organization.metadata ?? null,
    );
  } catch {
    // Region lookup must never block queuing; the task default applies.
    return undefined;
  }
}

/** One org read for a whole batch instead of one per version. */
export async function orgRegionForOrganization(
  organizationId: string,
): Promise<ReturnType<typeof triggerRegionFromOrg> | undefined> {
  try {
    const organization = await getOrgMetadata(organizationId);
    return triggerRegionFromOrg(organization?.metadata ?? null);
  } catch {
    return undefined;
  }
}

export async function queueDocsConversion(versionId: string): Promise<boolean> {
  return queueTask({
    id: "convert-docs-to-pdf",
    versionId,
    label: "queue-docs",
    region: await orgRegionFor(versionId),
  });
}

export async function queueAudioProcessing(
  versionId: string,
): Promise<boolean> {
  return queueTask({
    id: "process-audio",
    versionId,
    label: "queue-audio",
  });
}

export async function queueVideoProcessing(
  versionId: string,
): Promise<boolean> {
  return queueTask({
    id: "process-video",
    versionId,
    label: "queue-video",
  });
}

/** Queue PDF page processing in the org's Trigger region. */
export async function queuePdfProcessing(versionId: string): Promise<boolean> {
  return queueTask({
    id: "process-pdf-pages",
    versionId,
    label: "queue-pdf",
    region: await orgRegionFor(versionId),
  });
}

export async function queueUnzipProcessing(
  versionId: string,
): Promise<boolean> {
  return queueTask({
    id: "unzip-upload",
    versionId,
    label: "queue-unzip",
    // Same org-region pinning as PDF/docs processing: archive contents are
    // processed where the org's data region says, not the default region.
    region: await orgRegionFor(versionId),
  });
}
