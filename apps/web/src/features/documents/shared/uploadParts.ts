/** Single PUT at or below this size; above it, parts of this size. S3 allows
 *  10,000 parts of 5 MiB-5 GiB, so 100 MiB parts cover any plan's limit. */
export const UPLOAD_PART_BYTES = 100 * 1024 * 1024;

/** Exact part sizes for a presigned multipart plan; the sum must equal `size`. */
export function partSizes(size: number): number[] {
  if (size <= UPLOAD_PART_BYTES) return [size];
  const sizes: number[] = [];
  for (let offset = 0; offset < size; offset += UPLOAD_PART_BYTES) {
    sizes.push(Math.min(UPLOAD_PART_BYTES, size - offset));
  }
  return sizes;
}
