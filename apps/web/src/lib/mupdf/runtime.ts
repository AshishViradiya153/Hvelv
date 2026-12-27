import { MAX_PDF_PROCESS_BYTES } from "@/lib/constants/fileTypes";

export { MAX_PDF_PROCESS_BYTES };

export class PdfTooLargeError extends Error {
  readonly bytes: number;
  readonly maxBytes: number;

  constructor(bytes: number, maxBytes = MAX_PDF_PROCESS_BYTES) {
    super(
      `PDF exceeds the native processing limit (${bytes} > ${maxBytes} bytes)`,
    );
    this.name = "PdfTooLargeError";
    this.bytes = bytes;
    this.maxBytes = maxBytes;
  }
}

type MuPdfModule = typeof import("mupdf");

/** mupdf types the WASM module global as `any`; describe the config we set. */
type MuPdfModuleConfig = {
  onAbort?: ((reason: unknown) => never) | undefined;
  printErr?: ((message: unknown) => void) | undefined;
  [key: string]: unknown;
};

let configured = false;

function configureMupdfRuntime(): void {
  if (configured) return;
  const existing: unknown = globalThis.$libmupdf_wasm_Module;
  const current = (
    typeof existing === "object" && existing !== null ? existing : {}
  ) as MuPdfModuleConfig;
  globalThis.$libmupdf_wasm_Module = {
    ...current,
    onAbort: (reason: unknown) => {
      throw new Error(`MuPDF WASM aborted: ${String(reason)}`);
    },
    printErr: (message: unknown) => {
      console.warn("[mupdf]", String(message));
    },
  } satisfies MuPdfModuleConfig;
  configured = true;
}

export async function loadMupdf(): Promise<MuPdfModule> {
  configureMupdfRuntime();
  return import("mupdf");
}

export function assertPdfWithinNativeLimit(
  pdfBuffer: Uint8Array,
  maxBytes = MAX_PDF_PROCESS_BYTES,
): void {
  if (pdfBuffer.byteLength > maxBytes) {
    throw new PdfTooLargeError(pdfBuffer.byteLength, maxBytes);
  }
}

function ignoreError(error: unknown): void {
  void error;
}

export function releaseMupdfMemory(
  mupdf: Pick<MuPdfModule, "emptyStore" | "shrinkStore">,
): void {
  try {
    mupdf.shrinkStore(50);
  } catch (error) {
    ignoreError(error);
  }
  try {
    mupdf.emptyStore();
  } catch (error) {
    ignoreError(error);
  }
}

export function releaseMupdfHandles(
  ...handles: Array<{ destroy(): void } | null | undefined>
): void {
  for (const handle of handles) {
    try {
      handle?.destroy();
    } catch (error) {
      ignoreError(error);
    }
  }
}
