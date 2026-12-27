import "server-only";

import { waitUntil } from "@vercel/functions";

import { emitDownloadEvent } from "@/features/analytics/server";
import type { ApiKeyContext } from "@/features/auth/server";
import { emitDocumentDownloadedWebhook } from "@/lib/api/handlers/documents/downloadEmit";

export async function auditApiDownload(params: {
  request: Request;
  context: ApiKeyContext;
  document: { id: string; name: string };
  version: { id: string; versionNumber: number; contentType: string | null };
  dataroomId?: string | undefined;
}): Promise<void> {
  const { request, context, document, version, dataroomId } = params;
  // Analytics and the document.downloaded webhook must not add latency
  // to the served download.
  waitUntil(
    Promise.allSettled([
      emitDownloadEvent({
        organizationId: context.organizationId,
        dataroomId,
        documentIds: [document.id],
        documentNames: { [document.id]: document.name },
        downloadType: "SINGLE_DOCUMENT",
        versionNumbersByDocument: { [document.id]: version.versionNumber },
        actorId: context.userId,
        // A person's identity, not the key id (undefined on session transport).
        actorName: context.userEmail,
        actorType: "API",
        channel: "api",
        request,
      }),
      emitDocumentDownloadedWebhook({
        organizationId: context.organizationId,
        document: { id: document.id, name: document.name },
        viewerId: context.userId,
      }),
    ]),
  );
}
