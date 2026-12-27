import {
  getFileCategoryFromMime,
  getMimeFromExtension,
} from "@/lib/constants/fileTypes";

export const getFileExtension = (filename: string): string | null => {
  const parts = filename.split(".");
  if (parts.length < 2) return null;
  const extension = parts[parts.length - 1];
  if (!extension) return null;
  return extension.toLowerCase();
};

/** Category (not a document type) for the filename's extension, or null. */
export const getDocumentTypeFromFilename = (
  filename: string,
): string | null => {
  const extension = getFileExtension(filename);
  if (!extension) return null;

  const mimeType = getMimeFromExtension(extension);
  if (!mimeType) return null;

  const category = getFileCategoryFromMime(mimeType);
  return category || null;
};

export function getMimeHintFromLocalFile(file: {
  name: string;
  type?: string | null | undefined;
}): string | null {
  let mime = (file.type && String(file.type).trim()) || "";
  if (!mime || mime === "application/octet-stream") {
    const ext = getFileExtension(file.name);
    const detected = ext ? getMimeFromExtension(ext) : null;
    if (detected) mime = detected;
  }
  if (mime.toLowerCase() === "video/matroska") {
    mime = "video/x-matroska";
  }
  return mime || null;
}
