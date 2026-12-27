/* @license Enterprise */

import "server-only";

import type { PrivateS3State } from "@/features/billing/shared/types";

export type { PrivateS3State };

export type PrivateS3Access = {
  state: PrivateS3State;
  canWrite: boolean;
  canRead: boolean;
  graceEndsAt: Date | null;
};
