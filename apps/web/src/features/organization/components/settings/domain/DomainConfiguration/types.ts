import type { Domain } from "@/features/organization/hooks/org/switcher/useDomains";

export type {
  DnsVerificationRecord,
  Verification,
} from "../useDomainVerification";

export interface DomainConfigurationProps {
  domain: Domain;
  organizationSlug: string;
}

export interface DnsRecordEntry {
  type: string;
  name: string;
  value: string;
  ttl?: string | undefined;
}
