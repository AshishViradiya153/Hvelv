import {
  setFlagParam,
  setVerifiedParam,
  setViewerParam,
} from "@/features/content/shared/tables/params/tableParams.ts";
import { QUERY_KEYS } from "@/lib/constants/tableQueryKeys";

export type VisitFetchOptions = {
  page: number;
  perPage: number;
  since?: number | undefined;
  until?: number | undefined;
  verifiedOnly?: boolean | undefined;
  verifiedKey?: string | undefined;
  viewer?: string | undefined;
  downloadedOnly?: boolean | undefined;
  agreementOnly?: boolean | undefined;
  internalOnly?: boolean | undefined;
  sort?: string | undefined;
};

export function appendVisitParams(
  target: URLSearchParams,
  opts: VisitFetchOptions,
): void {
  target.set("page", String(opts.page));
  target.set("perPage", String(opts.perPage));

  if (opts.since) target.set("since", String(opts.since));
  if (opts.until) target.set("until", String(opts.until));
  if (opts.sort) target.set("sort", opts.sort);
  if (opts.verifiedKey) {
    setVerifiedParam(target, opts.verifiedOnly ?? false, opts.verifiedKey);
  }
  setViewerParam(target, opts.viewer);
  setFlagParam(
    target,
    opts.downloadedOnly,
    QUERY_KEYS.documentVisits.downloaded,
  );
  setFlagParam(target, opts.agreementOnly, QUERY_KEYS.documentVisits.agreement);
  setFlagParam(target, opts.internalOnly, QUERY_KEYS.documentVisits.internal);
}
