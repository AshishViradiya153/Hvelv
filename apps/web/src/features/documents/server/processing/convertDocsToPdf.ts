import "server-only";

import { db } from "@hvelv/db";

import { readCappedBytes } from "@/lib/api/bodyLimit";
import { ApiError } from "@/lib/api/errors";
import { env } from "@/lib/env";
import { MAX_PDF_PROCESS_BYTES, PdfTooLargeError } from "@/lib/mupdf/runtime";
import { discardResponseBody, fetchStorageUrl } from "@/lib/storage/safeFetch";
import { getSignedDownloadUrl } from "@/lib/storage/signedUrl";
import { targetForVersionRow } from "@/lib/storage/versionKey";

const MAX_CONVERSION_SOURCE_BYTES = 128 * 1024 * 1024;

/** Cap violation → typed terminal error (deterministic, never retried). */
function asTooLarge(error: unknown, maxBytes: number): unknown {
  if (error instanceof ApiError && error.code === "payload_too_large") {
    return new PdfTooLargeError(maxBytes + 1, maxBytes);
  }
  return error;
}
const GOTENBERG_TIMEOUT_MS = 10 * 60 * 1000;

/** Converts docs/slides to PDF via Gotenberg; the buffer is returned, never stored. */
export async function convertDocsToPdf(
  documentVersionId: string,
): Promise<Buffer> {
  const documentVersion = await db.query.DocumentVersion.findFirst({
    where: { id: documentVersionId },
    with: {
      document: {
        with: {
          Organization: true,
        },
      },
    },
  });

  if (!documentVersion) {
    throw new Error(`Document version ${documentVersionId} not found`);
  }

  if (documentVersion.type !== "docs" && documentVersion.type !== "slides") {
    throw new Error(
      `Document type ${documentVersion.type} is not supported for PDF conversion`,
    );
  }

  if (!documentVersion.originalFilePath) {
    throw new Error(
      `Document version ${documentVersionId} has no original file path`,
    );
  }

  console.warn(
    `[convert-docs-to-pdf] Getting signed URL for: ${documentVersion.originalFilePath}`,
  );
  const stampedTarget = targetForVersionRow(documentVersion);
  const fileUrl = await getSignedDownloadUrl(
    documentVersion.originalFilePath,
    documentVersion.document.organizationId,
    15 * 60,
    stampedTarget ? { target: stampedTarget } : {},
  );

  // Upload pinned bytes directly; Gotenberg must not follow a tenant storage redirect.
  const sourceResponse = await fetchStorageUrl(fileUrl, { timeoutMs: 60_000 });
  if (!sourceResponse.ok) {
    discardResponseBody(sourceResponse);
    throw new Error(
      `Failed to download source document (${sourceResponse.status})`,
    );
  }
  const sourceBytes = await readCappedBytes(
    sourceResponse,
    MAX_CONVERSION_SOURCE_BYTES,
    "Document is too large to convert",
  ).catch((error: unknown) => {
    throw asTooLarge(error, MAX_CONVERSION_SOURCE_BYTES);
  });
  const fileName =
    documentVersion.originalFilePath.split("/").pop() ?? "document";

  const formData = new FormData();
  formData.append(
    "files",
    new Blob([sourceBytes], {
      type: documentVersion.contentType ?? "application/octet-stream",
    }),
    fileName,
  );
  formData.append("quality", "75");

  console.warn(
    `[convert-docs-to-pdf] Converting to PDF using Gotenberg (file upload)...`,
  );

  // Must match the host port docker-compose publishes for Gotenberg.
  const gotenbergBaseUrl = env.GOTENBERG_API_URL || "http://localhost:3001";

  const gotenbergUrl = `${gotenbergBaseUrl.replace(/\/$/, "")}/forms/libreoffice/convert`;

  let pdfBuffer: Buffer;
  try {
    const gotenbergAuthHeader: Record<string, string> = {};
    const gotenbergSecret = env.GOTENBERG_SECRET;
    // Documents are sent to the converter in full: production never talks to
    // an unauthenticated one.
    if (!gotenbergSecret && process.env.NODE_ENV === "production") {
      throw new Error("GOTENBERG_SECRET is required in production");
    }

    if (gotenbergSecret) {
      const credentials = Buffer.from(`gotenberg:${gotenbergSecret}`).toString(
        "base64",
      );
      gotenbergAuthHeader["Authorization"] = `Basic ${credentials}`;
    }

    const conversionResponse = await fetch(gotenbergUrl, {
      method: "POST",
      body: formData,
      headers: {
        ...gotenbergAuthHeader,
      },
      signal: AbortSignal.timeout(GOTENBERG_TIMEOUT_MS),
    });

    if (!conversionResponse.ok) {
      const errorBody: unknown = await readCappedBytes(
        conversionResponse,
        1024 * 1024,
        "Conversion error response too large",
      )
        .then((bytes) => {
          try {
            return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
          } catch {
            return {};
          }
        })
        .catch(() => ({}));
      const detail =
        typeof errorBody === "object" &&
        errorBody !== null &&
        "message" in errorBody &&
        typeof errorBody.message === "string"
          ? errorBody.message
          : null;
      throw new Error(
        `Conversion failed: ${detail || conversionResponse.statusText} (${conversionResponse.status})`,
      );
    }

    // Native processing rejects PDFs over the processing cap anyway, so
    // cap the converted read there instead of buffering up to 512 MiB.
    pdfBuffer = Buffer.from(
      await readCappedBytes(
        conversionResponse,
        MAX_PDF_PROCESS_BYTES,
        "Converted PDF is too large",
      ).catch((error: unknown) => {
        throw asTooLarge(error, MAX_PDF_PROCESS_BYTES);
      }),
    );
  } catch (error) {
    console.error(`[convert-docs-to-pdf] Gotenberg conversion failed:`, error);
    throw new Error(
      `Failed to convert document to PDF: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }

  if (pdfBuffer.length === 0) {
    throw new Error("PDF conversion returned empty buffer");
  }

  console.warn(
    `[convert-docs-to-pdf] Successfully converted to PDF (${pdfBuffer.length} bytes)`,
  );

  return pdfBuffer;
}
