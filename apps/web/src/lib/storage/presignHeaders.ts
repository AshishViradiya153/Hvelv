export const PUT_SIGNED_HEADERS = new Set(["content-length", "content-type"]);

export const PART_SIGNED_HEADERS = new Set(["content-length"]);

export const PRESIGN_HOISTABLE_HEADERS = new Set([
  "x-amz-server-side-encryption",
]);
