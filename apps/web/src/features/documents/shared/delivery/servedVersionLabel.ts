/** Labels belong to the bytes actually served, not to the uploaded original:
 * a transcode is always an mp4, so it keeps neither the original MIME nor its
 * extension. Converted PDFs are labelled by their caller (contentType is PDF). */
export function servedVersionLabel(input: {
  type: string | null;
  contentType: string | null;
  originalFileName?: string | null | undefined;
  transcodedFilePath?: string | null | undefined;
  /** Key the caller is about to stream. */
  originalFilePath?: string | null | undefined;
  /** Stored PDF rendition of docs/slides. */
  convertedPdfPath?: string | null | undefined;
  docName?: string | null | undefined;
  fallbackName: string;
  fallbackMime: string;
}): { mime: string; fileName: string } {
  const isMedia = input.type === "video" || input.type === "audio";
  if (isMedia && input.transcodedFilePath) {
    const fileName = input.transcodedFilePath.split("/").pop();
    return {
      mime: input.type === "audio" ? "audio/mp4" : "video/mp4",
      fileName: fileName || input.fallbackName,
    };
  }
  // Docs/slides preview as their converted PDF: when the caller serves that
  // rendition, the name must not keep the .docx/.pptx extension.
  if (
    input.convertedPdfPath &&
    input.originalFilePath === input.convertedPdfPath
  ) {
    const sourceName =
      input.originalFileName || input.docName || input.fallbackName;
    const baseName = sourceName.replace(/\.[^/.]+$/, "") || "document";
    return { mime: "application/pdf", fileName: `${baseName}.pdf` };
  }
  return {
    mime: input.contentType || input.fallbackMime,
    fileName: input.originalFileName || input.docName || input.fallbackName,
  };
}
