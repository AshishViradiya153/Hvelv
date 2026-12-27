/* @license Enterprise */

import "server-only";

import { db } from "@hvelv/db";

import { isBillingEnabled } from "@/features/billing/server/billingEnabled";
import { ApiError } from "@/lib/api/errors";

import { PRIVATE_S3_GRACE_MS } from "../constants";
import type { PrivateS3Access } from "../types";
import { lookupEntitlement } from "./entitlementLookup";
import { resolvePrivateS3Access } from "./privateS3Decision";

export function privateS3GraceEndsAtFrom(from: Date = new Date()): Date {
  return new Date(from.getTime() + PRIVATE_S3_GRACE_MS);
}

export async function getPrivateS3Access(
  organizationId: string,
): Promise<PrivateS3Access> {
  const billingEnabled = isBillingEnabled();
  if (!billingEnabled) {
    return resolvePrivateS3Access({
      sub: null,
      isEntitled: async () => false,
      billingEnabled,
    });
  }

  const sub = await db.query.OrgSubscription.findFirst({
    columns: {
      status: true,
      accessDeniedAt: true,
      suspendedAt: true,
      privateS3CancelAt: true,
      privateS3GraceEndsAt: true,
      privateS3DisconnectedAt: true,
    },
    where: { organizationId },
  });

  return resolvePrivateS3Access({
    sub,
    isEntitled: () => lookupEntitlement(organizationId, "privateS3"),
    billingEnabled,
  });
}

const WRITE_DENIED_MESSAGE =
  "Private S3 storage is an add-on. Add Private S3 storage in Billing to connect or write to your own bucket.";
const READ_DENIED_MESSAGE =
  "Private S3 storage access has ended. Add Private S3 storage in Billing to access files in your own bucket.";

export async function assertPrivateS3Write(
  organizationId: string,
): Promise<void> {
  const access = await getPrivateS3Access(organizationId);
  if (!access.canWrite) {
    throw new ApiError({
      code: "exceeded_limit",
      message:
        access.state === "expired_read_only" || access.state === "disconnected"
          ? READ_DENIED_MESSAGE
          : WRITE_DENIED_MESSAGE,
    });
  }
}

export async function assertPrivateS3Read(
  organizationId: string,
): Promise<void> {
  const access = await getPrivateS3Access(organizationId);
  if (!access.canRead) {
    throw new ApiError({
      code: "exceeded_limit",
      message: READ_DENIED_MESSAGE,
    });
  }
}
