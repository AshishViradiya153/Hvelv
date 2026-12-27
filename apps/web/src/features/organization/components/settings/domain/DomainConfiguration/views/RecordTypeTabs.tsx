"use client";

import { Trans } from "@lingui/react/macro";

import { Badge } from "@hvelv/ui/components/badge";
import { Button } from "@hvelv/ui/components/button";
import { NavMenu, NavMenuItem } from "@hvelv/ui/components/navMenu";
import { cn } from "@hvelv/ui/lib/utils";

import { A_RECORD, CNAME_RECORD } from "@/lib/i18n/globalTerms";

import type { DnsRecordType } from "../useDnsRecordUi";

interface RecordTypeTabsProps {
  recordType: DnsRecordType;
  onRecordTypeChange: (type: DnsRecordType) => void;
  subdomain: string | null;
}

export function RecordTypeTabs({
  recordType,
  onRecordTypeChange,
  subdomain,
}: RecordTypeTabsProps) {
  return (
    <NavMenu className="-ml-1.5">
      <NavMenuItem active={recordType === "A"}>
        <Button
          variant="link"
          onClick={() => onRecordTypeChange("A")}
          className={cn(
            "inline-flex items-center gap-2 no-underline hover:no-underline",
            recordType === "A" && "text-foreground font-medium",
          )}
          text={
            <>
              {A_RECORD}
              {!subdomain && (
                <Badge variant="default">
                  <Trans>recommended</Trans>
                </Badge>
              )}
            </>
          }
        />
      </NavMenuItem>
      <NavMenuItem active={recordType === "CNAME"}>
        <Button
          variant="link"
          onClick={() => onRecordTypeChange("CNAME")}
          className={cn(
            "inline-flex items-center gap-2 no-underline hover:no-underline",
            recordType === "CNAME" && "text-foreground font-medium",
          )}
          text={
            <>
              {CNAME_RECORD}
              {subdomain && (
                <Badge variant="default">
                  <Trans>recommended</Trans>
                </Badge>
              )}
            </>
          }
        />
      </NavMenuItem>
    </NavMenu>
  );
}
