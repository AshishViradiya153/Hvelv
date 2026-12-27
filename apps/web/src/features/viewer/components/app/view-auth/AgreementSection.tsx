"use client";

import Link from "next/link";
import { Trans } from "@lingui/react/macro";

import { PUBLIC_TERMS_URL } from "@hvelv/shared/lib/brand";
import { Checkbox } from "@hvelv/ui/components/checkbox";
import { ArrowUpRight } from "@hvelv/ui/components/icons";
import { Label } from "@hvelv/ui/components/label";

interface AgreementSectionProps {
  agreementDocumentName: string;
  isAgreementAccepted: boolean;
  isAgreementPending: boolean;
  needsReaccept: boolean;
  onAgreementChange: (checked: boolean) => void;
  onOpenSidebar: () => void | Promise<void>;
}

export function AgreementSection({
  agreementDocumentName,
  isAgreementAccepted,
  isAgreementPending,
  needsReaccept,
  onAgreementChange,
  onOpenSidebar,
}: AgreementSectionProps) {
  const handleAgreementLinkClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    void onOpenSidebar();
  };

  return (
    <div className="space-y-2">
      <div className="flex items-start gap-3">
        <Checkbox
          id="agreement-checkbox"
          checked={isAgreementAccepted}
          disabled={isAgreementPending}
          onCheckedChange={onAgreementChange}
          className="mt-0.5 shrink-0"
        />
        <Label
          htmlFor="agreement-checkbox"
          className="flex-1 cursor-pointer text-sm leading-relaxed text-inherit"
        >
          <span className="block">
            <Trans>
              I have read and agree to the{" "}
              <Link
                href={PUBLIC_TERMS_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary hover:text-primary/80 inline font-medium underline-offset-3 hover:underline hover:decoration-dotted"
                onClick={(e) => e.stopPropagation()}
              >
                Terms of Service
              </Link>{" "}
              and the terms of{" "}
              <Link
                href="#"
                onClick={handleAgreementLinkClick}
                className="text-primary hover:text-primary/80 inline cursor-pointer font-medium underline-offset-3 hover:underline hover:decoration-dotted"
              >
                {agreementDocumentName}
                <ArrowUpRight className="ml-1 inline h-3.5 w-3.5 align-middle" />
              </Link>
              .
            </Trans>
          </span>
          <span className="text-muted-foreground mt-1 block">
            <Trans>Check this box, then choose Accept and Continue.</Trans>
          </span>
        </Label>
      </div>
      {needsReaccept && (
        <p className="text-destructive text-xs" role="alert">
          <Trans>
            The agreement was updated. Review it and accept it again to
            continue.
          </Trans>
        </p>
      )}
    </div>
  );
}
