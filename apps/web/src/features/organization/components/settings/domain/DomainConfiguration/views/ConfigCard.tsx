"use client";

import { useLingui } from "@lingui/react/macro";

import { escapeHtml } from "@hvelv/shared/lib/html";
import { Card, CardContent } from "@hvelv/ui/components/card";

import type { DomainVerificationStatus } from "@/lib/api/handlers/domains/[domain]/verify/handlers";
import { CNAME_RECORD, DNS, DOMAIN } from "@/lib/i18n/globalTerms";

import { DnsRecord } from "../DnsRecord";
import type { Verification } from "../types";
import type { DnsRecordType } from "../useDnsRecordUi";
import { getTxtRecordName } from "../verificationLabels";
import { ConfigHeader } from "./ConfigHeader";
import { RecordTypeTabs } from "./RecordTypeTabs";

interface ConfigCardProps {
  domainJson: Verification["response"]["domainJson"];
  configJson: Verification["response"]["configJson"];
  domainSlug: string;
  apexDomain: string;
  subdomain: string | null;
  status: DomainVerificationStatus;
  statusLabel: string;
  isFetching: boolean;
  isLoading?: boolean | undefined;
  onRefresh: () => void;
  recordType: DnsRecordType;
  onRecordTypeChange: (type: DnsRecordType) => void;
  copied: string | null;
  onCopy: (text: string, label: string) => void;
  txtToken?: string | undefined;
}

export function ConfigCard({
  domainJson,
  configJson,
  domainSlug,
  apexDomain,
  subdomain,
  status,
  statusLabel,
  isFetching,
  isLoading = false,
  onRefresh,
  recordType,
  onRecordTypeChange,
  copied,
  onCopy,
  txtToken,
}: ConfigCardProps) {
  const { t } = useLingui();

  const txtVerification =
    status === "Pending Verification"
      ? domainJson?.verification?.find((x) => x.type === "TXT")
      : undefined;

  const recommendedIPv4 = configJson?.recommendedIPv4?.[0]?.value[0];
  const recommendedCNAME = configJson?.recommendedCNAME?.[0]?.value;
  const domainDisplayName = domainJson?.name || domainSlug;
  const subdomainDisplayName = subdomain || "www";

  // Escape user-controlled domain names before they're injected into the
  // dangerouslySetInnerHTML strings below (XSS hardening).
  const safeApexDomain = escapeHtml(apexDomain);
  const safeDomainDisplayName = escapeHtml(domainDisplayName);

  const apexInstructionsWithTxt = t`To configure your apex ${DOMAIN} <code>${safeApexDomain}</code>, set the following records on your ${DNS} provider:`;
  const apexInstructionsAOnly = t`To configure your apex ${DOMAIN} <code>${safeApexDomain}</code>, set the following A record on your ${DNS} provider:`;
  const subdomainTxtInstructions = t`To configure your subdomain <code>${safeDomainDisplayName}</code>, set the following records on your ${DNS} provider:`;
  const subdomainCnameInstructions = t`To configure your subdomain <code>${safeDomainDisplayName}</code>, set the following ${CNAME_RECORD} on your ${DNS} provider:`;

  const txtVerificationWarning = t`Warning: if you are using this domain for another site, setting this TXT record will transfer domain ownership away from that site and break it. Please exercise caution when setting this record; make sure that the domain that is shown in the TXT verification value is actually the <b><i>domain you want to use</i></b> - <b><i>not your production site</i></b>.`;

  const txtRecord = [
    ...(txtVerification
      ? [
          {
            type: txtVerification.type,
            name: getTxtRecordName(txtVerification, apexDomain),
            value: txtVerification.value,
          },
        ]
      : []),
    // Ownership proof: proves control of this hostname to us directly,
    // independent of the platform verification above.
    ...(txtToken
      ? [
          {
            type: "TXT",
            name: `_hvelv.${domainSlug}`,
            value: txtToken,
          },
        ]
      : []),
  ];

  return (
    <Card>
      <CardContent className="space-y-4 overflow-hidden px-4">
        <ConfigHeader
          status={status}
          statusLabel={statusLabel}
          isFetching={isFetching}
          onRefresh={onRefresh}
        />

        {status !== "Valid Configuration" && (
          <div className="pt-2">
            <RecordTypeTabs
              recordType={recordType}
              onRecordTypeChange={onRecordTypeChange}
              subdomain={subdomain}
            />

            <div className="mt-4 space-y-4">
              {recordType === "A" && (
                <DnsRecord
                  instructions={
                    txtVerification
                      ? apexInstructionsWithTxt
                      : apexInstructionsAOnly
                  }
                  records={[
                    {
                      type: "A",
                      name: "@",
                      value: recommendedIPv4 || "76.76.21.21",
                      ttl: "86400",
                    },
                    ...txtRecord,
                  ]}
                  warning={txtVerification ? txtVerificationWarning : undefined}
                  copied={copied}
                  onCopy={onCopy}
                  isLoading={isLoading}
                />
              )}

              {recordType === "CNAME" && (
                <DnsRecord
                  instructions={
                    txtVerification
                      ? subdomainTxtInstructions
                      : subdomainCnameInstructions
                  }
                  records={[
                    {
                      type: "CNAME",
                      name: subdomainDisplayName,
                      value: recommendedCNAME || "cname.hvelv.io",
                      ttl: "86400",
                    },
                    ...txtRecord,
                  ]}
                  warning={txtVerification ? txtVerificationWarning : undefined}
                  copied={copied}
                  onCopy={onCopy}
                  isLoading={isLoading}
                />
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
