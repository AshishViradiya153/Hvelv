"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { Card, CardContent } from "@hvelv/ui/components/card";
import { AlertCircle } from "@hvelv/ui/components/icons";

import { DNS } from "@/lib/i18n/globalTerms";

import { DnsRecord } from "../DnsRecord";
import type { Verification } from "../types";
import type { DnsRecordType } from "../useDnsRecordUi";

interface ConflictsCardProps {
  configJson: NonNullable<Verification["response"]["configJson"]>;
  subdomain: string | null;
  recordType: DnsRecordType;
  copied: string | null;
  onCopy: (text: string, label: string) => void;
}

export function ConflictsCard({
  configJson,
  subdomain,
  recordType,
  copied,
  onCopy,
}: ConflictsCardProps) {
  const { t } = useLingui();

  const conflictRecordsInstructions = t`Please remove the following conflicting ${DNS} records from your ${DNS} provider:`;
  const afterwardsInstructions = t`Afterwards, set the following record on your ${DNS} provider:`;

  const cnameTarget =
    configJson.recommendedCNAME?.[0]?.value || "cname.hvelv.io";
  const aRecordValue =
    configJson.recommendedIPv4?.[0]?.value[0] || "76.76.21.21";
  const recordName = recordType === "A" ? "@" : subdomain || "www";
  const recordValue = recordType === "A" ? aRecordValue : cnameTarget;

  return (
    <Card>
      <CardContent className="space-y-4 px-4">
        <div className="text-warning flex items-center gap-2">
          <AlertCircle className="h-5 w-5" />
          <span className="font-medium">
            <Trans>Conflicting {DNS} Records</Trans>
          </span>
        </div>
        <div className="text-muted-foreground text-sm">
          <Trans>
            Please remove the following conflicting {DNS} records from your{" "}
            {DNS}
            provider:
          </Trans>
        </div>
        <DnsRecord
          instructions={conflictRecordsInstructions}
          records={(configJson.conflicts ?? []).map((conflict) => ({
            type: conflict.type,
            name: conflict.name,
            value: conflict.value,
          }))}
          copied={copied}
          onCopy={onCopy}
        />
        <DnsRecord
          instructions={afterwardsInstructions}
          records={[
            {
              type: recordType,
              name: recordName,
              value: recordValue,
              ttl: "86400",
            },
          ]}
          copied={copied}
          onCopy={onCopy}
        />
      </CardContent>
    </Card>
  );
}
