"use client";

import { toast } from "sonner";

import { docDownloadUrl } from "@/features/documents/shared/delivery/documentPreview.ts";
import { downloadFile } from "@/lib/utils/file/downloadFile";

export type OrgDocumentDownloadOptions = {
  organizationSlug: string;
  documentId: string;
  documentName?: string | undefined;
  dataroomId?: string | undefined;
  space?: "personal" | undefined;
};

export type OrgDocDownloadToastMsgs = {
  loading: string;
  success: string;
  error: (error: unknown) => string;
};

export async function downloadOrgDocument({
  documentId,
  documentName,
  dataroomId,
  space,
}: OrgDocumentDownloadOptions): Promise<string> {
  return downloadFile({
    endpoint: docDownloadUrl(documentId, dataroomId, space),
    filename: documentName || undefined,
  });
}

export function runOrgDocDownloadWithToast(
  params: OrgDocumentDownloadOptions,
  messages: OrgDocDownloadToastMsgs,
) {
  toast.promise(downloadOrgDocument(params), messages);
}
