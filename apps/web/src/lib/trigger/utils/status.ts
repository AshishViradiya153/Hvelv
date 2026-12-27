import "server-only";

import { auth, metadata } from "@trigger.dev/sdk/v3";

import { getOrganizationRegion } from "@/lib/storage/s3Config";
import type { JsonObject } from "@/lib/types/jsonValue";

import type { ProgressStatus } from "./status-schema";

export type { ProgressStatus } from "./status-schema";

export function updateStatus(status: ProgressStatus) {
  metadata.set("status", status);
}

export async function generateAccessToken(tags: string | string[]) {
  const tagList = (Array.isArray(tags) ? tags : [tags]).filter(Boolean);
  if (tagList.length === 0) {
    throw new Error("generateAccessToken requires at least one tag");
  }

  return auth.createPublicToken({
    scopes: {
      read: {
        tags: tagList,
      },
    },
    // Must outlive the longest task run (30m maxDuration) so the subscription never dies mid-run.
    expirationTime: "1h",
  });
}

export type TriggerRegion = "us-east-1" | "eu-central-1";

export function triggerRegionFromOrg(
  organizationMetadata: string | Record<string, unknown> | null | undefined,
): TriggerRegion {
  const region = getOrganizationRegion(
    organizationMetadata as string | JsonObject | null | undefined,
  );
  return region === "us-east-1" ? "us-east-1" : "eu-central-1";
}
