import "server-only";

import { Readable } from "node:stream";
import { GetObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";

import type { StorageTarget } from "@hvelv/object-storage";

import { getOrgPlanKey } from "@/features/billing/server/assertPlanLimit";
import {
  isFileAllowedByExtensions,
  planExtensions,
} from "@/features/billing/shared/plans/planFileTypes";
import { ApiError } from "@/lib/api/errors";
import { probeBytes } from "@/lib/security/contentProbe";
import { deleteOrphanUpload } from "@/lib/storage/deleteOrphanUpload";
import { getOrgS3 } from "@/lib/storage/s3Client";
import { resolveUploadContentType } from "@/lib/utils/file/sanitizeContentType";

const PROBE_BYTES = 4096;

export type ScanContext = {
  organizationId: string;
  key: string;
  fileName?: string | null | undefined;
  declaredContentType?: string | null | undefined;
  /** Pre-resolved client avoids re-validating endpoints. */
  s3?: Awaited<ReturnType<typeof getOrgS3>> | undefined;
  /** Upload-time stamped target; wins over current-config routing. */
  target?: StorageTarget | undefined;
};

/** Signature/type gate (not AV): probe 4 KiB, mismatch deletes (422); SVG refused, infra failures never delete. */
export async function scanObjectForMalware(args: ScanContext): Promise<void> {
  const { organizationId, key } = args;
  const { client, config } =
    args.s3 ??
    (await getOrgS3(
      organizationId,
      key,
      args.target ? { target: args.target } : {},
    ));

  const head = await client.send(
    new HeadObjectCommand({ Bucket: config.bucket, Key: key }),
  );
  const size =
    typeof head.ContentLength === "number" ? head.ContentLength : null;
  if (size === null) {
    throw new ApiError({
      code: "bad_request",
      message: "Upload not found for this organization",
    });
  }

  // Byte probe (always on). Some storage proxies ignore Range and would return
  // the whole object; cap the read at 4 KiB.
  const probeHead = await client.send(
    new GetObjectCommand({
      Bucket: config.bucket,
      Key: key,
      Range: `bytes=0-${PROBE_BYTES - 1}`,
    }),
  );
  const probeBytesArray = await readProbeBytes(probeHead.Body, PROBE_BYTES);
  const resolvedContentType = resolveUploadContentType({
    declaredType: args.declaredContentType,
    fileName: args.fileName ?? null,
    bytes: probeBytesArray,
  });
  const probe = probeBytes({
    bytes: probeBytesArray,
    declaredType: resolvedContentType,
    fileName: args.fileName ?? null,
  });
  if (!probe.ok) {
    await deleteOrphanUpload({
      organizationId,
      key,
      label: `content-probe:${probe.reason}`,
      ...(args.target ? { target: args.target } : {}),
      ...(args.s3 ? { orgS3: args.s3 } : {}),
    });
    throw new ApiError({
      code: "unprocessable_entity",
      message:
        "The file's content does not match its type. Re-upload the original file.",
    });
  }
}

/** Read-only signature probe for objects we may not delete (e.g. customer
 * bucket imports): same checks as scanObjectForMalware, minus HEAD/delete. */
export async function probeObjectBytes(args: {
  client: Awaited<ReturnType<typeof getOrgS3>>["client"];
  bucket: string;
  key: string;
  declaredContentType: string | null | undefined;
  fileName: string | null | undefined;
}): Promise<{ ok: true } | { ok: false; reason: string }> {
  try {
    const head = await args.client.send(
      new GetObjectCommand({
        Bucket: args.bucket,
        Key: args.key,
        Range: `bytes=0-${PROBE_BYTES - 1}`,
      }),
    );
    const bytes = await readProbeBytes(head.Body, PROBE_BYTES);
    const resolved = resolveUploadContentType({
      declaredType: args.declaredContentType,
      fileName: args.fileName ?? null,
      bytes,
    });
    const probe = probeBytes({
      bytes,
      declaredType: resolved,
      fileName: args.fileName ?? null,
    });
    return probe.ok ? { ok: true } : { ok: false, reason: probe.reason };
  } catch (error) {
    return {
      ok: false,
      reason: error instanceof Error ? error.message : "probe_failed",
    };
  }
}

export type IngestVerdict =
  { ok: true; resolvedContentType: string } | { ok: false; reason: string };

/** Probe one object; never throws and never deletes — a mismatch was already deleted by the caller. */
export async function scanIngestItem(args: {
  organizationId: string;
  key: string | null | undefined;
  fileName: string | null | undefined;
  declaredContentType: string | null | undefined;
  storageType: string;
  target?: StorageTarget | undefined;
}): Promise<IngestVerdict> {
  try {
    if (args.storageType !== "EXTERNAL" && args.key) {
      await scanObjectForMalware({
        organizationId: args.organizationId,
        key: args.key,
        fileName: args.fileName ?? null,
        declaredContentType: args.declaredContentType,
        target: args.target,
      });
    }
    const safeType = resolveUploadContentType({
      declaredType: args.declaredContentType,
      fileName: args.fileName ?? null,
    });
    const allowed = planExtensions(await getOrgPlanKey(args.organizationId));
    if (
      !isFileAllowedByExtensions(
        { name: args.fileName ?? "", type: safeType },
        allowed,
      )
    ) {
      return {
        ok: false,
        reason: "This file type is not available on your plan.",
      };
    }
    return { ok: true, resolvedContentType: safeType };
  } catch (error) {
    if (error instanceof ApiError && error.code === "unprocessable_entity") {
      // Content mismatch: object already deleted inside scanObjectForMalware.
      return { ok: false, reason: "The file failed content validation." };
    }
    // Infra/unexpected (S3, DB): bytes stay put so the client can retry.
    console.error("scanIngestItem: validation unavailable", error);
    return {
      ok: false,
      reason: "File validation is temporarily unavailable. Please try again.",
    };
  }
}

// SDK body conversion helpers (node SDK returns Readable; aws-sdk/client-s3 v3).
async function readProbeBytes(
  body: unknown,
  maxBytes: number,
): Promise<Uint8Array> {
  if (!body) return new Uint8Array();
  if (body instanceof Uint8Array) {
    return body.subarray(0, Math.min(body.length, maxBytes));
  }
  const readable = sdkBodyToNodeStream(body);
  const chunks: Buffer[] = [];
  let total = 0;
  try {
    for await (const chunk of readable) {
      const buf = Buffer.isBuffer(chunk)
        ? chunk
        : Buffer.from(chunk as Uint8Array);
      const remaining = maxBytes - total;
      if (remaining <= 0) break;
      const bytes = buf.subarray(0, remaining);
      chunks.push(bytes);
      total += bytes.length;
      if (total >= maxBytes) break;
    }
    return Buffer.concat(chunks, total);
  } finally {
    readable.destroy();
  }
}

function sdkBodyToNodeStream(body: unknown): Readable {
  if (body instanceof Readable) return body;
  const readable = body as {
    transformToWebStream?: (() => ReadableStream<Uint8Array>) | undefined;
  };
  if (typeof readable.transformToWebStream === "function") {
    return Readable.fromWeb(
      readable.transformToWebStream() as Parameters<typeof Readable.fromWeb>[0],
    );
  }
  return Readable.from(body as AsyncIterable<Uint8Array>);
}
