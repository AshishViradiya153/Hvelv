import "server-only";

import type { Link } from "@hvelv/db";

export interface SecurityMeta {
  emailProtected: boolean;
  emailAuthenticated: boolean;
  hasPassword: boolean;
  enableAgreement: boolean;
  expiresAt: string | null;
  allowDownload: boolean;
}

export function buildSecurityMeta(link: Link): SecurityMeta {
  return {
    emailProtected: link.emailProtected,
    emailAuthenticated: link.emailAuthenticated,
    hasPassword: Boolean(link.password),
    enableAgreement: Boolean(link.enableAgreement),
    expiresAt: link.expiresAt?.toISOString() ?? null,
    allowDownload: Boolean(link.allowDownload),
  };
}

export function parseSecurityMeta(metadata: unknown): SecurityMeta | null {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
    return null;
  }

  const m = metadata as Record<string, unknown>;
  if (
    typeof m["emailProtected"] !== "boolean" ||
    typeof m["emailAuthenticated"] !== "boolean" ||
    typeof m["hasPassword"] !== "boolean" ||
    typeof m["enableAgreement"] !== "boolean" ||
    typeof m["allowDownload"] !== "boolean"
  ) {
    return null;
  }

  return {
    emailProtected: m["emailProtected"],
    emailAuthenticated: m["emailAuthenticated"],
    hasPassword: m["hasPassword"],
    enableAgreement: m["enableAgreement"],
    expiresAt: typeof m["expiresAt"] === "string" ? m["expiresAt"] : null,
    allowDownload: m["allowDownload"],
  };
}
