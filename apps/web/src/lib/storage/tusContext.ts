import "server-only";

import { AsyncLocalStorage } from "node:async_hooks";

import type { JsonObject } from "@/lib/types/jsonValue";

export type TusUploadOrg = {
  organizationId: string;
  organizationMetadata?: string | JsonObject | null | undefined;
  /** Dashboard uploader; stamped on the finished object so later steps can verify ownership.
   * Absent for guest file-request uploads. */
  userId?: string | undefined;
};

const storage = new AsyncLocalStorage<TusUploadOrg>();

export function runWithTusUploadOrg<T>(
  value: TusUploadOrg,
  fn: () => T | Promise<T>,
): T | Promise<T> {
  return storage.run(value, fn);
}

export function getTusUploadOrg(): TusUploadOrg | undefined {
  return storage.getStore();
}
