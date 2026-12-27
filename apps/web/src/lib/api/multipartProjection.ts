import "server-only";

import { createHash } from "node:crypto";

import { ApiError } from "@/lib/api/errors";
import { sha256Hex } from "@/lib/crypto/sha256";

/** Projected while streaming: the boundary is random and uploads are too big to buffer twice. */

/** A field value longer than this is hashed instead of kept in memory. */
const MAX_FIELD_VALUE_BYTES = 64 * 1024;

/** Part headers are a few lines (name/filename/content-type); anything bigger is malformed. */
const MAX_HEADER_BYTES = 8 * 1024;

export type MultipartProjection = {
  fields: string[];
  files: string[];
};

type PartState =
  | {
      kind: "field";
      name: string;
      hash: ReturnType<typeof createHash>;
      size: number;
      prefix: Buffer;
    }
  | {
      kind: "file";
      name: string;
      fileName: string;
      type: string;
      hash: ReturnType<typeof createHash>;
      size: number;
    };

export function multipartBoundary(contentType: string | null): string | null {
  if (!contentType) return null;
  const match = /boundary=(?:"([^"]+)"|([^;\r\n]+))/i.exec(contentType);
  if (!match) return null;
  const boundary = (match[1] ?? match[2] ?? "").trim();
  return boundary.length > 0 ? boundary : null;
}

function parsePartHeaders(headers: string): {
  name: string | null;
  fileName: string | null;
  type: string | null;
} {
  const nameMatch = /(?:^|[;\r\n])\s*name="([^"]*)"/i.exec(headers);
  const fileMatch = /filename="([^"]*)"/i.exec(headers);
  const typeMatch = /content-type:\s*([^\r\n]+)/i.exec(headers);
  return {
    name: nameMatch?.[1] ?? null,
    fileName: fileMatch?.[1] ?? null,
    type: typeMatch?.[1]?.trim() ?? null,
  };
}

function assertHeaderSize(size: number): void {
  if (size > MAX_HEADER_BYTES) {
    throw new ApiError({
      code: "bad_request",
      message: "Multipart header section is too large.",
    });
  }
}

function partProjection(part: PartState): string {
  if (part.kind === "field") {
    // JSON-encode so a value containing newlines/colons cannot impersonate
    // extra fields and collide with a different multipart body's hash.
    if (part.size > MAX_FIELD_VALUE_BYTES) {
      return JSON.stringify([part.name, `sha256:${part.hash.digest("hex")}`]);
    }
    return JSON.stringify([part.name, part.prefix.toString("utf8")]);
  }
  return JSON.stringify([
    part.name,
    part.fileName,
    part.type.trim().toLowerCase(),
    part.size,
    part.hash.digest("hex"),
  ]);
}

function appendFieldBytes(
  part: Extract<PartState, { kind: "field" }>,
  body: Buffer,
): void {
  part.hash.update(body);
  part.size += body.byteLength;
  if (part.prefix.byteLength < MAX_FIELD_VALUE_BYTES) {
    const room = MAX_FIELD_VALUE_BYTES - part.prefix.byteLength;
    part.prefix = Buffer.concat([
      part.prefix,
      body.subarray(0, Math.min(room, body.byteLength)),
    ]);
  }
}

/** The boundary is consumed, never returned. */
export async function projectMultipartBody(
  read: () => Promise<Uint8Array | null>,
  boundary: string,
): Promise<MultipartProjection> {
  const delimiter = Buffer.from(`\r\n--${boundary}`, "latin1");
  const firstDelimiter = Buffer.from(`--${boundary}`, "latin1");
  const headerTerminator = Buffer.from("\r\n\r\n", "latin1");

  const fields: string[] = [];
  const files: string[] = [];

  let pending: Buffer = Buffer.alloc(0);
  // Header bytes already scanned for the terminator, kept out of `pending` so
  // the per-chunk concat stays proportional to the chunk, not the header.
  let headerParts: Buffer[] = [];
  let headerBytes = 0;
  // "preamble" -> the first boundary, "headers" -> part headers, "body" -> part content,
  // "boundary" -> the delimiter that just ended a part, "done" -> the closing delimiter was seen.
  type ParseState = "preamble" | "headers" | "body" | "boundary" | "done";
  const parse: { state: ParseState; current: PartState | null } = {
    state: "preamble",
    current: null,
  };

  const finishPart = () => {
    const part = parse.current;
    if (!part) return;
    const projection = partProjection(part);
    if (part.kind === "field") fields.push(projection);
    else files.push(projection);
    parse.current = null;
  };

  const consume = (chunk: Buffer) => {
    pending = pending.length === 0 ? chunk : Buffer.concat([pending, chunk]);
    for (;;) {
      if (parse.state === "done") {
        pending = Buffer.alloc(0);
        return;
      }
      if (parse.state === "preamble") {
        const index = pending.indexOf(firstDelimiter);
        if (index === -1) {
          // Keep only what could still start the boundary.
          pending = pending.subarray(
            Math.max(0, pending.length - firstDelimiter.length + 1),
          );
          return;
        }
        pending = pending.subarray(index + firstDelimiter.length);
        parse.state = "boundary";
        continue;
      }
      if (parse.state === "boundary") {
        if (pending.length === 0) return;
        if (pending[0] === 0x2d && pending[1] === 0x2d) {
          // Closing delimiter "--": the body ends here.
          parse.state = "done";
          pending = Buffer.alloc(0);
          return;
        }
        if (pending[0] === 0x0d && pending[1] === 0x0a) {
          pending = pending.subarray(2);
          parse.state = "headers";
          continue;
        }
        // Tolerate a boundary followed by transport padding.
        const lineEnd = pending.indexOf("\r\n");
        if (lineEnd === -1) return;
        pending = pending.subarray(lineEnd + 2);
        parse.state = "headers";
        continue;
      }
      if (parse.state === "headers") {
        const headerEnd = pending.indexOf(headerTerminator);
        if (headerEnd === -1) {
          // Keep only what could still start the terminator; the rest is header.
          const keep = headerTerminator.length - 1;
          if (pending.length > keep) {
            const headerPart = pending.subarray(0, pending.length - keep);
            headerBytes += headerPart.length;
            assertHeaderSize(headerBytes);
            headerParts.push(headerPart);
            pending = pending.subarray(pending.length - keep);
          }
          return;
        }
        assertHeaderSize(headerBytes + headerEnd);
        const headers = Buffer.concat([
          ...headerParts,
          pending.subarray(0, headerEnd),
        ]).toString("latin1");
        headerParts = [];
        headerBytes = 0;
        pending = pending.subarray(headerEnd + headerTerminator.length);
        const parsed = parsePartHeaders(headers);
        if (!parsed.name) {
          // A part without a name carries nothing we can project.
          parse.state = "body";
          parse.current = null;
          continue;
        }
        if (parsed.fileName !== null) {
          parse.current = {
            kind: "file",
            name: parsed.name,
            fileName: parsed.fileName,
            type: parsed.type ?? "",
            hash: createHash("sha256"),
            size: 0,
          };
        } else {
          parse.current = {
            kind: "field",
            name: parsed.name,
            hash: createHash("sha256"),
            size: 0,
            prefix: Buffer.alloc(0),
          };
        }
        parse.state = "body";
        continue;
      }
      const index = pending.indexOf(delimiter);
      if (index === -1) {
        // Keep the bytes that could still be the start of a delimiter.
        const keep = delimiter.length - 1;
        if (pending.length > keep) {
          const body = pending.subarray(0, pending.length - keep);
          pending = pending.subarray(pending.length - keep);
          const part = parse.current;
          if (part?.kind === "file") {
            part.hash.update(body);
            part.size += body.byteLength;
          } else if (part?.kind === "field") {
            appendFieldBytes(part, body);
          }
        }
        return;
      }
      const body = pending.subarray(0, index);
      const part = parse.current;
      if (part?.kind === "file") {
        part.hash.update(body);
        part.size += body.byteLength;
      } else if (part?.kind === "field") {
        appendFieldBytes(part, body);
      }
      finishPart();
      pending = pending.subarray(index);
      parse.state = "boundary";
    }
  };

  for (;;) {
    const chunk = await read();
    if (!chunk) break;
    consume(Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength));
  }
  // The body ended without a closing delimiter: the last part still counts.
  if (parse.state === "body") {
    const part = parse.current;
    if (part?.kind === "file") {
      part.hash.update(pending);
      part.size += pending.byteLength;
    } else if (part?.kind === "field") {
      appendFieldBytes(part, pending);
    }
    finishPart();
  }

  fields.sort();
  files.sort();
  return { fields, files };
}

/** The projection hash: the same digest the buffered implementation produced. */
export function projectionHash(projection: MultipartProjection): string {
  const parts = [...projection.fields, ...projection.files];
  return sha256Hex(Buffer.from(`${parts.length}\n${parts.join("\n")}`, "utf8"));
}
