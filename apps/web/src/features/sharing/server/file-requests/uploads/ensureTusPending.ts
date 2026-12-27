import "server-only";

import type { NextRequest, NextResponse } from "next/server";

import { parseTusCreateInput } from "@/features/sharing/server/file-requests/uploads/tusMeta";
import {
  rememberTusPending,
  type TusPendingContext,
} from "@/features/sharing/server/file-requests/uploads/tusPending";
import { validateTusCreate } from "@/features/sharing/server/file-requests/uploads/uploadShared";
import type { JsonObject } from "@/lib/types/jsonValue";
import { orgIdFromTusObjectKey } from "@/lib/utils/awsRegion";

export type TusPendingBootstrap = {
  organizationMetadata: string | JsonObject | null | undefined;
  maxSizeBytes: number;
};

export type TusPending =
  | { ok: true; pending: TusPendingContext }
  | { ok: false; reason: "forbidden"; response: NextResponse }
  | { ok: false; reason: "not_found" };

type ValidatedUpload = Extract<
  Awaited<ReturnType<typeof validateTusCreate>>,
  { ok: true }
>;

export async function rememberValidatedTusPending(options: {
  objectKey: string;
  linkId: string;
  organizationId: string;
  validation: ValidatedUpload;
  getBootstrap: (linkId: string) => Promise<TusPendingBootstrap>;
}): Promise<TusPendingContext> {
  const bootstrap = await options.getBootstrap(options.linkId);
  const pending: TusPendingContext = {
    linkId: options.linkId,
    organizationId: options.organizationId,
    organizationMetadata: options.validation.link.organization.metadata,
    maxSizeBytes: bootstrap.maxSizeBytes,
    viewerId: options.validation.visitor.viewerId,
    viewId: options.validation.visitor.viewId,
    replaceDocumentId: options.validation.replaceDocumentId,
    updateMode: options.validation.updateMode,
    targetParentId: options.validation.targetParentId,
    relativePath: options.validation.relativePath,
    boardItemId: options.validation.boardItemId,
    requestDestFolderId: options.validation.requestDestFolderId,
  };
  await rememberTusPending(options.objectKey, pending);
  return pending;
}

export async function ensureTusPending(options: {
  req: NextRequest;
  linkId: string;
  objectKey: string;
  metadata?: Record<string, unknown> | undefined;
  getBootstrap: (linkId: string) => Promise<TusPendingBootstrap>;
}): Promise<TusPending> {
  const organizationId = orgIdFromTusObjectKey(options.objectKey);
  if (!organizationId) return { ok: false, reason: "not_found" };

  const input =
    options.metadata !== undefined
      ? parseTusCreateInput(options.metadata)
      : null;
  const validation = await validateTusCreate(options.req, {
    linkId: options.linkId,
    ...(input
      ? {
          replaceDocumentId: input.update.replaceDocumentId,
          updateMode: input.update.updateMode,
          relativePath: input.relativePath,
          targetParentId: input.targetParentId,
          boardItemId: input.boardItemId,
          fileName: input.fileName,
        }
      : {}),
  });
  if (!validation.ok) {
    return { ok: false, reason: "forbidden", response: validation.response };
  }
  if (validation.link.organizationId !== organizationId) {
    return { ok: false, reason: "not_found" };
  }

  const pending = await rememberValidatedTusPending({
    objectKey: options.objectKey,
    linkId: options.linkId,
    organizationId,
    validation,
    getBootstrap: options.getBootstrap,
  });
  return { ok: true, pending };
}
