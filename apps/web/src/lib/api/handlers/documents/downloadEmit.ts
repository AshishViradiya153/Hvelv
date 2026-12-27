import "server-only";

import { db } from "@hvelv/db";

import { emitDocDownload } from "@/lib/webhooks/emitOperations";

/** lib-layer emitter for member/API document downloads (v1 audit path). */
export async function emitDocumentDownloadedWebhook(args: {
  organizationId: string;
  document: { id: string; name: string | null };
  viewerId: string;
}): Promise<void> {
  await emitDocDownload({
    tx: db,
    organizationId: args.organizationId,
    document: args.document,
    viewer: { id: args.viewerId, email: null, name: null },
  });
}
