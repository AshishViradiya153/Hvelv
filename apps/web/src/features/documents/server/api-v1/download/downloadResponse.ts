import "server-only";

import { NextResponse } from "next/server";

import type { ApiKeyContext } from "@/features/auth/server";
import { auditApiDownload } from "@/features/documents/server/api-v1/download/auditApiDownload";
import { downloadDataroomId } from "@/features/documents/server/api-v1/download/downloadAttribution";
import { signOrgDownload } from "@/features/documents/server/delivery/signOrgDownload";

type DownloadableVersion = Parameters<typeof signOrgDownload>[0]["version"] & {
  id: string;
  versionNumber: number;
  contentType: string | null;
};

/** Sign, audit and shape the download response shared by both v1 download routes. */
export async function downloadResponse(params: {
  request: Request;
  context: ApiKeyContext;
  document: { id: string; name: string };
  version: DownloadableVersion;
}) {
  const { request, context, document, version } = params;
  const { downloadUrl, fileName, directDownload, expiresAt } =
    await signOrgDownload({
      context,
      organizationId: context.organizationId,
      version,
      docName: document.name,
    });
  await auditApiDownload({
    request,
    context,
    document,
    version,
    dataroomId: await downloadDataroomId({
      request,
      context,
      documentId: document.id,
    }),
  });
  return NextResponse.json({
    data: {
      downloadUrl,
      fileName,
      directDownload,
      expiresAt: expiresAt.toISOString(),
    },
  });
}
