import type { TusOpts } from "@uppy/tus";

import type { UploadBody, UploadMeta } from "./uppyContext";

const TUS_CHUNK_BYTES = 4 * 1024 * 1024;

type TusTransport = TusOpts<UploadMeta, UploadBody>;

export function tusTransport(
  endpoint: string,
  options: { resumeAcrossSessions?: boolean | undefined } = {},
): TusTransport {
  return {
    endpoint,
    retryDelays: [0, 1000, 3000, 5000],
    removeFingerprintOnSuccess: true,
    storeFingerprintForResuming: options.resumeAcrossSessions ?? true,
    chunkSize: TUS_CHUNK_BYTES,
    // Single POST for files under one chunk; keeps the body cap above intact.
    uploadDataDuringCreation: true,
    withCredentials: true,
    onShouldRetry(error, retryAttempt, _tusOptions, next) {
      const status = error.originalResponse?.getStatus() ?? 0;
      // Fatal: the request itself was rejected; retrying it cannot succeed.
      if ([400, 403, 404, 409, 413].includes(status)) return false;
      // Session skew mid-upload: allow one retry, then stop.
      if (status === 401) return retryAttempt < 1;
      // Server gate says slow down: retry a few times, bounded.
      if (status === 429) return retryAttempt < 3;
      // Transient gateway/storage failures (and dropped connections): the
      // whole point of resumable uploads.
      if (status === 0 || status >= 500) return retryAttempt < 4;
      return next(error);
    },
  };
}
