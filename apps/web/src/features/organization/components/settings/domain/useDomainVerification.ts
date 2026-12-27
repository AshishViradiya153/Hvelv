"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import type { Domain } from "@/features/organization/hooks/org/switcher/useDomains";
import type { DomainVerificationStatus } from "@/lib/api/handlers/domains/[domain]/verify/handlers";
import { fetcherSchema } from "@/lib/fetcher";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";

export interface DnsVerificationRecord {
  type: string;
  domain: string;
  value: string;
}

interface DnsConflict {
  name: string;
  type: string;
  value: string;
}

export interface Verification {
  status: DomainVerificationStatus;
  response: {
    apexName?: string | undefined;
    domainJson?:
      | {
          name: string;
          apexName: string;
          verified: boolean;
          verification?: DnsVerificationRecord[] | undefined;
        }
      | undefined;
    configJson?:
      | {
          misconfigured: boolean;
          conflicts?: DnsConflict[] | undefined;
          recommendedIPv4?:
            | Array<{
                value: string[];
              }>
            | undefined;
          recommendedCNAME?:
            | Array<{
                value: string;
              }>
            | undefined;
        }
      | undefined;
  };
}

// API protocol values from the verify endpoint; display copy is localized
// separately in DomainConfiguration/verificationLabels.ts.
const VALID_CONFIGURATION: DomainVerificationStatus = "Valid Configuration";
const PENDING_VERIFICATION: DomainVerificationStatus = "Pending Verification";
const INVALID_CONFIGURATION: DomainVerificationStatus = "Invalid Configuration";
const DOMAIN_NOT_FOUND: DomainVerificationStatus = "Domain Not Found";
const CONFLICTING_DNS_RECORDS: DomainVerificationStatus =
  "Conflicting DNS Records";
const UNKNOWN_ERROR: DomainVerificationStatus = "Unknown Error";

const DOMAIN_VERIFICATION_STATUSES = [
  VALID_CONFIGURATION,
  PENDING_VERIFICATION,
  INVALID_CONFIGURATION,
  DOMAIN_NOT_FOUND,
  CONFLICTING_DNS_RECORDS,
  UNKNOWN_ERROR,
] as const satisfies readonly DomainVerificationStatus[];

const dnsVerificationRecordSchema = z.object({
  type: z.string(),
  domain: z.string(),
  value: z.string(),
});

const verificationSchema = z.object({
  status: z.enum(DOMAIN_VERIFICATION_STATUSES),
  response: z.object({
    apexName: z.string().optional(),
    domainJson: z
      .looseObject({
        name: z.string(),
        apexName: z.string(),
        verified: z.boolean(),
        verification: z.array(dnsVerificationRecordSchema).optional(),
      })
      .optional(),
    configJson: z
      .looseObject({
        misconfigured: z.boolean(),
        conflicts: z
          .array(
            z.object({
              name: z.string(),
              type: z.string(),
              value: z.string(),
            }),
          )
          .optional(),
        recommendedIPv4: z
          .array(z.object({ value: z.array(z.string()) }))
          .optional(),
        recommendedCNAME: z.array(z.object({ value: z.string() })).optional(),
      })
      .optional(),
  }),
});

const verificationEnvelopeSchema = z.union([
  z.object({ data: verificationSchema }),
  verificationSchema,
]);

export function useDomainVerification({
  domain,
  organizationSlug,
  enabled = false,
}: {
  domain: Domain;
  organizationSlug: string;
  enabled?: boolean | undefined;
}) {
  const { organizationSlug: orgSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug,
  });

  return useQuery<Verification>({
    queryKey: [
      orgDataKey(
        `/api/v1/domains/${domain.slug}/verify`,
        orgSlug,
        organizationId ?? domain.organizationId,
      ),
    ],
    queryFn: async (ctx) => {
      const body = await fetcherSchema(
        ctx.queryKey[0] as string,
        verificationEnvelopeSchema,
        { signal: ctx.signal },
      );
      return "data" in body ? body.data : body;
    },
    enabled,
    // Opt-in by default: one Vercel-backed GET per mounted row is too many;
    // callers fetch on expand/refresh, and focus refetches are off.
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });
}
