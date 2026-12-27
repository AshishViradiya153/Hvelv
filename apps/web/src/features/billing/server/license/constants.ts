/* @license Enterprise */

import "server-only";

import { PRIVATE_S3_GRACE_DAYS } from "@/features/billing/shared/entitlements.ts";

/** Read-only grace after the add-on ends. */
export const PRIVATE_S3_GRACE_MS = PRIVATE_S3_GRACE_DAYS * 24 * 60 * 60 * 1000;
