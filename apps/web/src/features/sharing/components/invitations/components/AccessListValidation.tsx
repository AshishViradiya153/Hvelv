"use client";

import { Plural } from "@lingui/react/macro";

import type { AccessParse } from "@hvelv/shared/lib/accessList";

type AccessListValidationProps = {
  data: AccessParse;
  variant?: "default" | "filter" | undefined;
};

export function AccessListValidation({
  data,
  variant = "default",
}: AccessListValidationProps) {
  const hasValid = data.valid.length > 0;
  const hasInvalid = data.invalid.length > 0;
  const hasBreakdown = data.emails.length > 0 || data.domains.length > 0;

  if (!hasValid && !hasInvalid) {
    return null;
  }

  const isFilter = variant === "filter";

  return (
    <div className="flex items-center gap-2 text-xs">
      {hasValid ? (
        <>
          <span className="text-success font-medium">
            {isFilter ? (
              <Plural
                value={data.valid.length}
                one="# valid entry"
                other="# valid entries"
              />
            ) : (
              <Plural value={data.valid.length} one="# valid" other="# valid" />
            )}
          </span>
          {hasBreakdown ? (
            <span className="text-muted-foreground">
              (
              {data.emails.length > 0 ? (
                <Plural
                  value={data.emails.length}
                  one="# email"
                  other="# emails"
                />
              ) : null}
              {data.emails.length > 0 && data.domains.length > 0 ? ", " : null}
              {data.domains.length > 0 ? (
                <Plural
                  value={data.domains.length}
                  one="# domain"
                  other="# domains"
                />
              ) : null}
              )
            </span>
          ) : null}
        </>
      ) : null}
      {hasInvalid ? (
        <span className="text-destructive font-medium">
          {isFilter ? (
            <Plural
              value={data.invalid.length}
              one="# invalid entry"
              other="# invalid entries"
            />
          ) : (
            <Plural
              value={data.invalid.length}
              one="# invalid"
              other="# invalid"
            />
          )}
        </span>
      ) : null}
    </div>
  );
}
