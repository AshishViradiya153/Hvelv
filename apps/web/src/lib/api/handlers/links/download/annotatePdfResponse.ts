/** Every PDF starts with this ASCII header; the annotate service must too. */
const PDF_MAGIC = new TextEncoder().encode("%PDF-");

type AnnotatePdfCheck =
  | { ok: true; body: ReadableStream<Uint8Array> }
  | {
      ok: false;
      reason: "content-type" | "empty" | "not-pdf";
      contentType: string | null;
    };

function hasPdfMagic(chunks: Uint8Array[], totalLength: number): boolean {
  if (totalLength < PDF_MAGIC.length) return false;
  let index = 0;
  for (const chunk of chunks) {
    for (const byte of chunk) {
      if (byte !== PDF_MAGIC[index]) return false;
      index += 1;
      if (index === PDF_MAGIC.length) return true;
    }
  }
  return false;
}

/** Validates the annotate PDF response: content type plus magic bytes, peeked and replayed. */
export async function checkAnnotatePdfResponse(
  response: Response,
): Promise<AnnotatePdfCheck> {
  const contentType = response.headers.get("content-type");
  if (!contentType?.startsWith("application/pdf")) {
    void response.body?.cancel().catch(() => undefined);
    return { ok: false, reason: "content-type", contentType };
  }
  if (!response.body) {
    return { ok: false, reason: "empty", contentType };
  }

  const reader = response.body.getReader();
  const head: Uint8Array[] = [];
  let headLength = 0;
  try {
    while (headLength < PDF_MAGIC.length) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value.byteLength === 0) continue;
      head.push(value);
      headLength += value.byteLength;
    }
  } catch (error) {
    await reader.cancel(error).catch(() => undefined);
    throw error;
  }

  if (!hasPdfMagic(head, headLength)) {
    await reader.cancel().catch(() => undefined);
    return {
      ok: false,
      reason: headLength === 0 ? "empty" : "not-pdf",
      contentType,
    };
  }

  return {
    ok: true,
    body: new ReadableStream<Uint8Array>({
      start(controller) {
        for (const chunk of head) controller.enqueue(chunk);
      },
      async pull(controller) {
        const { done, value } = await reader.read();
        if (done) {
          controller.close();
        } else {
          controller.enqueue(value);
        }
      },
      cancel(reason) {
        return reader.cancel(reason);
      },
    }),
  };
}
