import { parseCustomerStorage } from "@hvelv/object-storage/shared";

import type { JsonObject } from "@/lib/types/jsonValue";

export function normalizePrefix(raw: string): string {
  const t = raw.trim().replace(/^\/+/, "");
  if (!t) return "";
  return t.endsWith("/") ? t : `${t}/`;
}

/** Customer write prefix, e.g. `organizationId/hvelv/`. */
export function orgStoragePrefix(args: {
  organizationId: string;
  organizationMetadata: string | JsonObject | null | undefined;
}): string | null {
  const customer = parseCustomerStorage(args.organizationMetadata);
  if (!customer) return null;
  const inner = normalizePrefix(customer.keyPrefix ?? "hvelv/");
  return `${args.organizationId}/${inner}`;
}
