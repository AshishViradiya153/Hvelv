import "server-only";

import type { NextRequest } from "next/server";

import {
  enforceRateLimit,
  limitForIp,
  rateLimitSubject,
} from "@/lib/api/rateLimit";
import { getIPFromRequest } from "@/lib/utils/getIp";

export async function enforcePublicRateLimit(opts: {
  request: NextRequest;
  bucket: string;
  limit: number;
  windowSeconds: number;
  secondaryId?: string | undefined;
  failClosed?: boolean | undefined;
}): Promise<void> {
  const ip = getIPFromRequest(opts.request);
  const suffix = opts.secondaryId ? `:${opts.secondaryId}` : "";
  await enforceRateLimit({
    namespace: "public",
    identifier: `${rateLimitSubject(ip)}${suffix}`,
    bucket: opts.bucket,
    limit: limitForIp({ ip, limit: opts.limit }),
    windowSeconds: opts.windowSeconds,
    failClosed: opts.failClosed ?? true,
  });
}
