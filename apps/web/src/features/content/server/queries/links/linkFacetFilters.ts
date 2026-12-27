import "server-only";

import { eq, gte, isNotNull, isNull, lt, ne, type SQL } from "@hvelv/db";
import { Link } from "@hvelv/db/schema";

import { appendOrClause } from "@/features/content/server/links/linkWhere";
import {
  LINK_ALLOW_DOWNLOAD_FILTER,
  LINK_AUDIENCE_FILTER,
  LINK_EXPIRATION_FILTER,
  LINK_STATUS_FILTER,
  type LinkDownloadFilter,
  type LinkExpiresFilter,
  type LinkRoomAudienceFilter,
  type LinkStatusFilter,
} from "@/lib/constants/linkFilters";
import { andAll, orAll } from "@/lib/db/sqlPredicates";

export function applyLinkStatusFilter(
  conds: SQL[],
  statuses: LinkStatusFilter[] | undefined,
): void {
  if (!statuses?.length) return;

  const conditions: SQL[] = [];
  if (statuses.includes(LINK_STATUS_FILTER.ACTIVE)) {
    conditions.push(eq(Link.isActive, true));
  }
  if (statuses.includes(LINK_STATUS_FILTER.INACTIVE)) {
    conditions.push(eq(Link.isActive, false));
  }

  appendOrClause(conds, conditions);
}

export function applyLinkExpiresFilter(
  conds: SQL[],
  states: LinkExpiresFilter[] | undefined,
  now: Date = new Date(),
): void {
  if (!states?.length) return;

  const conditions: SQL[] = [];
  if (states.includes(LINK_EXPIRATION_FILTER.EXPIRED)) {
    conditions.push(lt(Link.expiresAt, now));
  }
  if (states.includes(LINK_EXPIRATION_FILTER.NO_EXPIRY)) {
    conditions.push(isNull(Link.expiresAt));
  }
  if (states.includes(LINK_EXPIRATION_FILTER.SCHEDULED)) {
    conditions.push(gte(Link.expiresAt, now));
  }

  appendOrClause(conds, conditions);
}

export function applyLinkDownloadFilter(
  conds: SQL[],
  values: LinkDownloadFilter[] | undefined,
): void {
  if (!values?.length) return;

  const allows = values.includes(LINK_ALLOW_DOWNLOAD_FILTER.ALLOWED);
  const disallows = values.includes(LINK_ALLOW_DOWNLOAD_FILTER.NOT_ALLOWED);

  if (allows && disallows) return;

  if (allows) {
    conds.push(eq(Link.allowDownload, true));
    return;
  }

  if (disallows) {
    conds.push(orAll(isNull(Link.allowDownload), ne(Link.allowDownload, true)));
  }
}

/** Group links vs general dataroom links; mirrors LinksTable `isGroupLink`. */
export function applyLinkAudienceFilter(
  conds: SQL[],
  values: LinkRoomAudienceFilter[] | undefined,
): void {
  if (!values?.length) return;

  const conditions: SQL[] = [];
  if (values.includes(LINK_AUDIENCE_FILTER.GROUP)) {
    conditions.push(
      orAll(eq(Link.audienceType, "GROUP"), isNotNull(Link.groupId)),
    );
  }
  if (values.includes(LINK_AUDIENCE_FILTER.GENERAL)) {
    conditions.push(
      andAll(ne(Link.audienceType, "GROUP"), isNull(Link.groupId)),
    );
  }

  appendOrClause(conds, conditions);
}
