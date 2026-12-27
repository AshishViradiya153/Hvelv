import { assertUploadSizeAllowed } from "@/features/billing/server/assertPlanLimit";
import { ApiError, apiErrorStatus } from "@/lib/api/errors";

export type TusRejection = { status_code: number; body: string };

/** Map our ApiError codes onto TUS's status_code/body contract. */
export function rejectApiError(error: ApiError): TusRejection & Error {
  const status = apiErrorStatus(error);
  return Object.assign(new Error(error.message), {
    status_code: status,
    body: status >= 500 ? "Upload rejected" : error.message,
  });
}

/** Checks the declared length on create and the S3 offset on finish. */
export async function planSizeRejection(
  organizationId: string,
  bytes: number | null | undefined,
): Promise<TusRejection | null> {
  if (bytes == null || !Number.isFinite(bytes) || bytes <= 0) return null;
  try {
    await assertUploadSizeAllowed(organizationId, bytes);
    return null;
  } catch (error) {
    if (error instanceof ApiError) {
      const status =
        error.code === "exceeded_limit" ? 413 : apiErrorStatus(error);
      return {
        status_code: status,
        body:
          status >= 500 ? "Upload size check is unavailable" : error.message,
      };
    }
    return {
      status_code: 503,
      body: "Upload size check is temporarily unavailable",
    };
  }
}
