"use client";

import type { FieldValues } from "react-hook-form";

import { publicAppHostname } from "@hvelv/shared/lib/brand";

export const DEFAULT_APP_DOMAIN_VALUE = "default";

export const ADD_DOMAIN_OPTION_VALUE = "__add_domain__";

export function getAppDomainHostname(): string {
  return publicAppHostname();
}

export function sanitizeKey(value: string): string {
  return value
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^\w\s\-/._\u0080-\uFFFF]/g, "");
}

export interface Domain {
  id: string;
  slug: string;
  verified: boolean;
  archived: boolean;
  primary?: boolean | undefined;
}

export interface LinkUrlValues extends FieldValues {
  domainId?: string | null | undefined;
  key?: string | undefined;
}
