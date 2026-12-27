export type BoardItemAction =
  | {
      type: "LINK";
      linkName: string;
      linkUrl: string;
    }
  | {
      type: "FILE_DOWNLOAD";
      documentId: string;
      documentName: string;
    }
  | {
      type: "FILE_UPLOAD";
      uploadNodeId: string | null;
      uploadFolderName: string;
    };

function normalizeTaskActionUrl(raw: string): string {
  const trimmed = raw.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function openTaskLink(url: string) {
  window.open(normalizeTaskActionUrl(url), "_blank", "noopener,noreferrer");
}

export async function downloadTaskDoc(
  organizationSlug: string,
  documentId: string,
  fileName: string,
) {
  const { downloadOrgDocument } = await import("@/features/documents");
  await downloadOrgDocument({
    organizationSlug,
    documentId,
    documentName: fileName,
  });
}
