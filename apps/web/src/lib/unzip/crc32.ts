/** IEEE CRC-32 (ZIP/zlib polynomial) via node:zlib — byte-loop JS
 * was the hottest CPU path in extraction over multi-GB archives. */
import { crc32 as zlibCrc32 } from "node:zlib";

export function createCrc32() {
  // Internal state is the pre-XOR register; zlib chains on final values.
  let crc = 0xffffffff;
  return {
    update(chunk: Uint8Array): void {
      crc = (zlibCrc32(chunk, (crc ^ 0xffffffff) >>> 0) ^ 0xffffffff) >>> 0;
    },
    digest(): number {
      return (crc ^ 0xffffffff) >>> 0;
    },
  };
}
