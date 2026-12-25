import { getDomain, parse } from "tldts";

import {
  cleanDomain,
  hasUserinfoAuthority,
  isValidDomainFormat,
  normalizeDomain,
} from "./domain.js";

const TLDTS_OPTIONS = { allowPrivateDomains: true } as const;

export function getApexDomain(domain: string): string {
  if (hasUserinfoAuthority(domain)) return domain.trim().toLowerCase();
  const cleaned = cleanDomain(domain);
  return getDomain(cleaned, TLDTS_OPTIONS) ?? cleaned;
}

export function isValidDomain(domain: string): boolean {
  if (!isValidDomainFormat(domain)) return false;
  return parse(normalizeDomain(domain), TLDTS_OPTIONS).domain !== null;
}
