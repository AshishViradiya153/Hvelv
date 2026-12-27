"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { CustomFieldResponseIcon } from "@hvelv/ui/components/icons/CustomFieldResponseIcon";
import { Separator } from "@hvelv/ui/components/separator";
import { Skeleton } from "@hvelv/ui/components/skeleton";

import { FormattedDateTime } from "@/components/common/FormattedDateTime";
import { useLinkFieldResponse } from "@/features/links";
import type { OrgScope } from "@/lib/query/orgScope";

type FieldResponseProps = OrgScope & {
  linkId: string;
  viewId: string;
};

export function CustomFieldResponseView({
  organizationSlug,
  organizationId,
  linkId,
  viewId,
}: FieldResponseProps) {
  const { t } = useLingui();
  const { response, isPending, error } = useLinkFieldResponse({
    organizationSlug,
    organizationId,
    linkId,
    viewId,
  });

  const viewerLabel =
    response?.viewerName || response?.viewerEmail || t`Anonymous viewer`;

  const content = isPending ? (
    <div className="space-y-4" aria-busy={true}>
      <div className="text-muted-foreground space-y-1 text-xs">
        <Skeleton className="h-3 w-32" />
        <Skeleton className="h-3 w-48" />
      </div>
      <div className="space-y-3">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </div>
    </div>
  ) : error ? (
    <div className="border-destructive/20 bg-destructive/5 rounded-lg border p-3">
      <p className="text-destructive text-sm">
        <Trans>Failed to load custom field response. Please try again.</Trans>
      </p>
    </div>
  ) : response && response.responses.length > 0 ? (
    <>
      <div className="text-muted-foreground space-y-1 text-xs">
        <div>{viewerLabel}</div>
        <div className="flex items-center gap-2">
          <FormattedDateTime
            date={response.viewedAt}
            relative={false}
            formatOptions={{
              month: "short",
              day: "numeric",
              year: "numeric",
              hour: "numeric",
              minute: "2-digit",
            }}
          />
          {response.submittedAt && (
            <>
              <span>•</span>
              <FormattedDateTime
                date={response.submittedAt}
                relative={false}
                formatOptions={{
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
                }}
              />
            </>
          )}
        </div>
      </div>

      <div className="space-y-3">
        {response.responses.map((fieldResponse, index) => {
          const value = fieldResponse.response.trim();
          return (
            <div key={fieldResponse.identifier}>
              <div className="flex items-start gap-3">
                <div className="text-muted-foreground border-border bg-muted grid h-6 w-6 shrink-0 place-items-center rounded-full border text-xs font-medium">
                  <span className="relative top-px leading-none tabular-nums">
                    {index + 1}
                  </span>
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="text-foreground text-xs font-medium">
                    {fieldResponse.label}
                  </div>
                  <div className="text-muted-foreground text-sm wrap-break-word">
                    {value || (
                      <span className="text-muted-foreground italic">
                        <Trans>No response</Trans>
                      </span>
                    )}
                  </div>
                </div>
              </div>
              {index < response.responses.length - 1 && (
                <Separator className="mt-3" />
              )}
            </div>
          );
        })}
      </div>
    </>
  ) : null;

  return (
    <div className="">
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <CustomFieldResponseIcon
            size={14}
            className="text-muted-foreground shrink-0"
          />
          <span className="text-foreground text-sm font-medium">
            <Trans>Custom Field Response</Trans>
          </span>
        </div>

        {content}
      </div>
    </div>
  );
}
