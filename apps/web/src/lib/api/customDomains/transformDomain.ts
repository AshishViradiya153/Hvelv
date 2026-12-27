import "server-only";

import { Domain } from "@hvelv/db/schema";

import { deriveDomainTxtToken } from "./domainTxtToken";

type DomainRow = typeof Domain.$inferSelect;

export interface TransformedDomain {
  id: string;
  slug: string;
  verified: boolean;
  expiredUrl: string | null;
  notFoundUrl: string | null;
  primary: boolean;
  archived: boolean;
  lastChecked: Date;
  invalidSince: Date | null;
  organizationId: string;
  createdAt: Date;
  updatedAt: Date;
  /** Public DNS TXT value proving control of this domain (see
   * domainTxtToken); safe to expose — it is meant to be published. */
  txtToken: string;
}

export const transformDomain = (domain: DomainRow): TransformedDomain => {
  return {
    id: domain.id,
    slug: domain.slug,
    verified: domain.verified,
    expiredUrl: domain.expiredUrl,
    notFoundUrl: domain.notFoundUrl,
    primary: domain.primary,
    archived: domain.archived,
    lastChecked: domain.lastChecked,
    invalidSince: domain.invalidSince ?? null,
    organizationId: domain.organizationId,
    createdAt: domain.createdAt,
    updatedAt: domain.updatedAt,
    txtToken: deriveDomainTxtToken(domain.id),
  };
};
