"use client";

import { Trans } from "@lingui/react/macro";

interface ListTruncationNoticeProps {
  total: number;
  cap: number;
}

/** Paged lists stop at `cap`; say so instead of showing a frozen pager. */
export function ListTruncationNotice({
  total,
  cap,
}: ListTruncationNoticeProps) {
  if (total <= cap) return null;
  return (
    <p role="status" className="text-muted-foreground text-xs">
      <Trans>
        Showing the first {cap} of {total} — narrow your filters to see more.
      </Trans>
    </p>
  );
}
