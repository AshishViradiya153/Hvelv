"use client";

import { useLingui } from "@lingui/react/macro";

import { getSubdomain } from "@hvelv/shared/lib/domain";

import { useDomainVerification } from "../useDomainVerification";
import type { DomainConfigurationProps } from "./types";
import { useDnsRecordUi } from "./useDnsRecordUi";
import { getVerificationStatusLabel } from "./verificationLabels";
import { ConfigCard } from "./views/ConfigCard";
import { ConflictsCard } from "./views/ConflictsCard";
import { ErrorCard } from "./views/ErrorCard";

const PENDING_VERIFICATION_STATUS = "Pending Verification";

export function DomainConfiguration({
  domain,
  organizationSlug,
}: DomainConfigurationProps) {
  const { t } = useLingui();
  const { data, isFetching, error, refetch } = useDomainVerification({
    domain,
    organizationSlug,
    // The expanded panel is the on-demand fetch for a row.
    enabled: true,
  });

  const verification = data?.response;
  // Verification API status discriminant (compared, never displayed as-is).
  const status = data?.status || PENDING_VERIFICATION_STATUS;
  const domainJson = verification?.domainJson;
  const configJson = verification?.configJson;

  const serverApex = verification?.apexName ?? domainJson?.apexName;
  const apexDomain = serverApex ?? domain.slug;
  const hostSource = domainJson?.name ?? domain.slug;
  const subdomain = serverApex ? getSubdomain(hostSource, serverApex) : null;

  const { recordType, setRecordType, copied, handleCopyRecord } =
    useDnsRecordUi(subdomain ? "CNAME" : "A");

  const isLoading = isFetching && !data;

  if (error) {
    return <ErrorCard isDomainNotFound={false} hasDomainJson={false} />;
  }

  if (status === "Conflicting DNS Records" && configJson?.conflicts) {
    return (
      <ConflictsCard
        configJson={configJson}
        subdomain={subdomain}
        recordType={recordType}
        copied={copied}
        onCopy={handleCopyRecord}
      />
    );
  }

  if (status === "Unknown Error" || status === "Domain Not Found") {
    return (
      <ErrorCard
        isDomainNotFound={status === "Domain Not Found"}
        hasDomainJson={Boolean(verification?.domainJson)}
      />
    );
  }

  return (
    <ConfigCard
      domainJson={domainJson}
      configJson={configJson}
      domainSlug={domain.slug}
      apexDomain={apexDomain}
      subdomain={subdomain}
      status={status}
      statusLabel={getVerificationStatusLabel(status, t)}
      isFetching={isFetching}
      isLoading={isLoading}
      onRefresh={() => refetch()}
      recordType={recordType}
      onRecordTypeChange={setRecordType}
      copied={copied}
      onCopy={handleCopyRecord}
      txtToken={domain.txtToken}
    />
  );
}
