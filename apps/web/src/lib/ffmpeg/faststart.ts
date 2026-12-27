import "server-only";

import { open } from "node:fs/promises";

import { ffmpeg, MEDIA_PROTOCOL_ALLOWLIST } from "./init";
import { spawnCmd } from "./spawn";

const ATOM_HEADER_BYTES = 8;
const MAX_TOP_LEVEL_ATOMS = 64;

/** Fast seeking needs moov before mdat; only ISO-BMFF types have that layout. */
const FASTSTART_MP4_FAMILY = new Set([
  "video/mp4",
  "audio/mp4",
  "audio/x-m4a",
  "video/x-m4v",
]);

/** MP3/WebM/Ogg/WAV have no moov/mdat, so they must not take this path. */
export function needsFaststart(
  contentType: string | null | undefined,
): boolean {
  return contentType ? FASTSTART_MP4_FAMILY.has(contentType) : false;
}

export async function moovBeforeMdat(
  filePath: string,
): Promise<boolean | null> {
  let handle;
  try {
    handle = await open(filePath, "r");
    const header = Buffer.alloc(ATOM_HEADER_BYTES);
    let offset = 0;
    let seenMdat = false;

    for (let i = 0; i < MAX_TOP_LEVEL_ATOMS; i++) {
      const { bytesRead } = await handle.read(
        header,
        0,
        ATOM_HEADER_BYTES,
        offset,
      );
      if (bytesRead < ATOM_HEADER_BYTES) break;

      const size = header.readUInt32BE(0);
      const type = header.toString("ascii", 4, 8);

      if (type === "mdat") seenMdat = true;
      if (type === "moov") return !seenMdat;

      if (size === 0) break;
      if (size === 1) {
        // 64-bit largesize follows the header and INCLUDES all 16 bytes.
        const ext = Buffer.alloc(8);
        const r = await handle.read(ext, 0, 8, offset + ATOM_HEADER_BYTES);
        if (r.bytesRead < 8) break;
        const big = ext.readBigUInt64BE(0);
        if (big < 16n || big > BigInt(Number.MAX_SAFE_INTEGER)) break;
        const next = offset + Number(big);
        if (next <= offset) break;
        offset = next;
      } else if (size < ATOM_HEADER_BYTES) {
        break;
      } else {
        offset += size;
      }
    }
  } catch {
    return null;
  } finally {
    await handle?.close();
  }

  return null;
}

export async function toFaststart(
  input: string,
  output: string,
): Promise<{ command: string }> {
  const args = [
    "-y",
    "-protocol_whitelist",
    MEDIA_PROTOCOL_ALLOWLIST,
    "-i",
    input,
    "-map",
    "0",
    "-c",
    "copy",
    "-movflags",
    "+faststart",
    output,
  ];

  await spawnCmd(ffmpeg(), args, "ffmpeg");

  return { command: `ffmpeg ${args.join(" ")}` };
}
