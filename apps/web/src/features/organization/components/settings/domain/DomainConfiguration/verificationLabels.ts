import { msg } from "@lingui/core/macro";
import type { useLingui } from "@lingui/react/macro";

import type { DomainVerificationStatus } from "@/lib/api/handlers/domains/[domain]/verify/handlers";
import { DNS, DOMAIN } from "@/lib/i18n/globalTerms";

import type { DnsVerificationRecord } from "./types";

type Tr = ReturnType<typeof useLingui>["t"];

export function getVerificationStatusLabel(
  status: DomainVerificationStatus,
  t: Tr,
): string {
  switch (status) {
    case "Valid Configuration":
      return t(msg`Valid Configuration`);
    case "Pending Verification":
      return t(msg`Pending Verification`);
    case "Invalid Configuration":
      return t(msg`Invalid Configuration`);
    case "Domain Not Found":
      return t(msg`${DOMAIN} Not Found`);
    case "Conflicting DNS Records":
      return t(msg`Conflicting ${DNS} Records`);
    case "Unknown Error":
      return t(msg`Unknown Error`);
    default:
      return status;
  }
}

/** TXT verification records are stored as "name.apexDomain" - strip the apex. */
export function getTxtRecordName(
  txtRecord: DnsVerificationRecord,
  apexDomain: string,
): string {
  const name = txtRecord.domain.trim().replace(/\.$/, "");
  const apex = apexDomain.trim().replace(/\.$/, "");
  // DNS names are case-insensitive; the apex record itself is the zone root.
  if (!apex || name.toLowerCase() === apex.toLowerCase()) return "@";
  const suffix = `.${apex.toLowerCase()}`;
  if (!name.toLowerCase().endsWith(suffix)) return name || "@";
  return name.slice(0, name.length - suffix.length);
}
