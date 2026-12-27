import "server-only";

import { ApiError } from "@/lib/api/errors";
import { isObjectReferenced } from "@/lib/storage/isObjectReferenced";

export const uploadAlreadyUsed = () =>
  new ApiError({
    code: "conflict",
    message: "This upload has already been used. Start a new upload.",
  });

/** Org prefix alone is not ownership: adopting bytes that back a document would hand them to an unauthorized caller. */
export async function assertKeyUnclaimed(
  organizationId: string,
  key: string | null | undefined,
): Promise<void> {
  if (!key) return;
  if (await isObjectReferenced(organizationId, key)) {
    throw uploadAlreadyUsed();
  }
}
