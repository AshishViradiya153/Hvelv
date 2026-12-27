export function generateTranscodedFilePath(
  originalFilePath: string,
  storageType: "S3_PATH" | "EXTERNAL",
  organizationId: string,
  documentId: string,
): string {
  if (storageType === "S3_PATH") {
    const pathParts = originalFilePath.split("/");
    const fileName = pathParts[pathParts.length - 1];

    if (!fileName) {
      throw new Error("Invalid S3 file path: no filename found");
    }

    const baseName = fileName.split(".")[0] || "video";
    const transcodedFileName = `${baseName}_transcoded.mp4`;

    return originalFilePath.replace(fileName, transcodedFileName);
  }
  // External originals: transcodes are ALWAYS stored in S3, never at the source URL.

  let baseName = "video";
  try {
    const url = new URL(originalFilePath);
    const urlPath = url.pathname;
    const urlFileName = urlPath.split("/").pop() || "";
    if (urlFileName) {
      baseName = urlFileName.split(".")[0] || "video";
    }
  } catch {
    const pathParts = originalFilePath.split("/");
    const fileName = pathParts[pathParts.length - 1];
    if (fileName) {
      baseName = fileName.split(".")[0] || "video";
    }
  }

  const transcodedFileName = `${baseName}_transcoded.mp4`;
  return `${organizationId}/documents/${documentId}/${transcodedFileName}`;
}
