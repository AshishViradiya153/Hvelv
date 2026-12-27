import { orgFetch } from "@/lib/fetcher";
import { valueToText } from "@/lib/utils/text/format";

export function filenameFromDisposition(
  header: string | null | undefined,
): string | undefined {
  if (!header || typeof header !== "string") return undefined;
  try {
    const starMatch = header.match(/filename\*\s*=\s*([^;]+)/i);
    if (starMatch?.[1]) {
      const value = starMatch[1].trim().replace(/^["']|["']$/g, "");
      const utf8Part = value.split("''").pop() ?? value;
      const decoded = decodeURIComponent(utf8Part);
      if (decoded) return decoded;
    }
    const filenameMatch = header.match(
      /filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/,
    );
    if (!filenameMatch?.[1]) return undefined;
    return decodeURIComponent(filenameMatch[1].replace(/['"]/g, ""));
  } catch {
    try {
      const fallback = header.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
      return fallback?.[1]?.replace(/['"]/g, "").trim() || undefined;
    } catch {
      return undefined;
    }
  }
}

function triggerBlobDownload(blobUrl: string, filename: string) {
  const link = document.createElement("a");
  link.href = blobUrl;
  link.rel = "noopener noreferrer";
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function saveBlobToDisk(blob: Blob, filename: string): void {
  saveBlobResponse(blob, filename);
}

function saveBlobResponse(blob: Blob, filename: string): void {
  const blobUrl = window.URL.createObjectURL(blob);
  triggerBlobDownload(blobUrl, filename);
  scheduleRevokeObjectURL(blobUrl);
}

function resolveBlobFilename(
  customFilename: string | undefined,
  contentDisposition: string | null,
  fallback: string,
): string {
  if (customFilename) return customFilename;
  if (contentDisposition) {
    const fromCd = filenameFromDisposition(contentDisposition);
    if (fromCd) return fromCd;
  }
  return fallback;
}

function scheduleRevokeObjectURL(blobUrl: string) {
  setTimeout(() => window.URL.revokeObjectURL(blobUrl), 30_000);
}

function triggerPresignedUrlFallback(presignedUrl: string, filename: string) {
  const link = document.createElement("a");
  link.href = presignedUrl;
  link.rel = "noopener noreferrer";
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

async function downloadFromPresignedUrl(
  presignedUrl: string,
  customFilename: string | undefined,
  jsonFileName: string | undefined,
): Promise<void> {
  let filename = customFilename ?? jsonFileName ?? "document";

  try {
    const fileResponse = await fetch(presignedUrl);
    if (!fileResponse.ok) {
      throw new Error("Failed to download file from URL");
    }

    const presignedContentDisposition = fileResponse.headers.get(
      "content-disposition",
    );
    if (presignedContentDisposition && !customFilename && !jsonFileName) {
      const decoded = filenameFromDisposition(presignedContentDisposition);
      if (decoded) filename = decoded;
    }

    const blob = await fileResponse.blob();
    const blobUrl = window.URL.createObjectURL(blob);
    triggerBlobDownload(blobUrl, filename);
    scheduleRevokeObjectURL(blobUrl);
  } catch {
    triggerPresignedUrlFallback(presignedUrl, filename);
  }
}

export interface DownloadFileOptions {
  /** Use GET for read-only export URLs; defaults to POST. */
  method?: "GET" | "POST" | undefined;
  endpoint: string;
  body?: Record<string, unknown> | undefined;
  filename?: string | undefined;
  headers?: Record<string, string> | undefined;
  onStart?: (() => void) | undefined;
  onSuccess?: ((message: string) => void) | undefined;
  onError?: ((error: Error) => void) | undefined;
}

/** A queued export returns the server message instead of a file. Returns short
 *  text for toasts. */
export async function downloadFile(
  options: DownloadFileOptions,
): Promise<string> {
  const {
    endpoint,
    body,
    method = "POST",
    filename: customFilename,
    headers = {},
    onStart,
    onSuccess,
    onError,
  } = options;

  try {
    onStart?.();

    const response = await orgFetch(endpoint, {
      method,
      headers: {
        ...(method === "POST" && body
          ? { "Content-Type": "application/json" }
          : {}),
        ...headers,
      },
      ...(method === "POST" && body ? { body: JSON.stringify(body) } : {}),
    });

    if (!response.ok) {
      // Read text once: JSON errors carry { error.message }; HTML/504 pages
      // don't parse, so fall back to a text snippet for the toast.
      const raw = await response.text().catch(() => "");
      let errorMessage = "";
      try {
        const errorBody = raw ? (JSON.parse(raw) as unknown) : {};
        const data = errorBody as {
          error?: { message?: unknown } | undefined;
          message?: unknown;
        };
        errorMessage = (
          valueToText(data.error?.message) || valueToText(data.message)
        ).trim();
      } catch {
        errorMessage = "";
      }
      if (!errorMessage) {
        errorMessage =
          raw.trim().replace(/\s+/g, " ").slice(0, 200) ||
          "Failed to download file";
      }
      throw new Error(errorMessage);
    }

    const contentType = response.headers.get("content-type");
    const contentDisposition = response.headers.get("content-disposition");
    const isAttachment =
      typeof contentDisposition === "string" &&
      contentDisposition.toLowerCase().includes("attachment");

    // Attachment wins over content-type: exports are application/json.
    if (isAttachment) {
      const blob = await response.blob();
      const filename = resolveBlobFilename(
        customFilename,
        contentDisposition,
        "download",
      );
      saveBlobResponse(blob, filename);

      const message = "Download started";
      onSuccess?.(message);
      return message;
    }

    const isJsonBody =
      typeof contentType === "string" &&
      (contentType.includes("application/json") ||
        contentType.includes("application/problem+json"));

    if (isJsonBody) {
      const rawParsed: unknown = await response.json();
      // Unwrap the v1 `{ data }` envelope when present.
      const parsed: unknown =
        rawParsed !== null &&
        typeof rawParsed === "object" &&
        "data" in rawParsed
          ? rawParsed.data
          : rawParsed;
      if (
        parsed &&
        typeof parsed === "object" &&
        "queued" in parsed &&
        (parsed as { queued?: unknown }).queued === true &&
        "message" in parsed &&
        typeof (parsed as { message?: unknown }).message === "string"
      ) {
        const message = (parsed as { message: string }).message;
        onSuccess?.(message);
        return message;
      }

      const { downloadUrl, fileName, directDownload } = parsed as {
        downloadUrl?: string | undefined;
        fileName?: string | undefined;
        directDownload?: boolean | undefined;
      };

      if (downloadUrl) {
        if (directDownload === true) {
          // S3 response-content-disposition forces an attachment, so navigate
          // to the URL and let the browser stream it to disk, not via a blob.
          triggerPresignedUrlFallback(
            String(downloadUrl),
            customFilename ?? fileName ?? "document",
          );

          const dlMessage = "Download started";
          onSuccess?.(dlMessage);
          return dlMessage;
        }

        await downloadFromPresignedUrl(
          String(downloadUrl),
          customFilename,
          fileName,
        );

        const dlMessage = "Download started";
        onSuccess?.(dlMessage);
        return dlMessage;
      }

      throw new Error("No download URL provided in response");
    }

    // No `isAttachment` here - attachment responses return early
    // above, so reaching this point means content-disposition is absent.
    const isBinaryResponse =
      contentType === "application/pdf" ||
      contentType?.startsWith("application/octet-stream") ||
      contentType?.startsWith("text/csv") ||
      contentType === "text/tab-separated-values" ||
      contentType?.startsWith(
        "application/vnd.openxmlformats-officedocument.",
      ) ||
      contentType?.startsWith("image/") ||
      contentType?.startsWith("video/") ||
      contentType?.startsWith("audio/") ||
      contentType?.startsWith("application/zip") ||
      contentType?.startsWith("application/x-");

    if (isBinaryResponse) {
      const blob = await response.blob();
      const filename = resolveBlobFilename(
        customFilename,
        contentDisposition,
        "document",
      );
      saveBlobResponse(blob, filename);

      const message = "File downloaded successfully";
      onSuccess?.(message);
      return message;
    }

    throw new Error("Unexpected response from download endpoint");
  } catch (error) {
    const err = error instanceof Error ? error : new Error(String(error));
    onError?.(err);
    throw err;
  }
}
