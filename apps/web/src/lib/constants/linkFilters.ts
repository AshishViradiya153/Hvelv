export const LINK_STATUS_FILTER = {
  ACTIVE: "active",
  INACTIVE: "inactive",
} as const;

export type LinkStatusFilter =
  (typeof LINK_STATUS_FILTER)[keyof typeof LINK_STATUS_FILTER];

const LINK_STATUS_VALUES = new Set<LinkStatusFilter>(
  Object.values(LINK_STATUS_FILTER),
);

export const LINK_EXPIRATION_FILTER = {
  EXPIRED: "expired",
  NO_EXPIRY: "no_expiry",
  SCHEDULED: "scheduled",
} as const;

export type LinkExpiresFilter =
  (typeof LINK_EXPIRATION_FILTER)[keyof typeof LINK_EXPIRATION_FILTER];

const LINK_EXPIRATION_VALUES = new Set<LinkExpiresFilter>(
  Object.values(LINK_EXPIRATION_FILTER),
);

export const LINK_ALLOW_DOWNLOAD_FILTER = {
  ALLOWED: "allowed",
  NOT_ALLOWED: "not_allowed",
} as const;

export type LinkDownloadFilter =
  (typeof LINK_ALLOW_DOWNLOAD_FILTER)[keyof typeof LINK_ALLOW_DOWNLOAD_FILTER];

const LINK_ALLOW_DOWNLOAD_VALUES = new Set<LinkDownloadFilter>(
  Object.values(LINK_ALLOW_DOWNLOAD_FILTER),
);

export const LINK_AUDIENCE_FILTER = {
  GROUP: "group",
  GENERAL: "general",
} as const;

export type LinkRoomAudienceFilter =
  (typeof LINK_AUDIENCE_FILTER)[keyof typeof LINK_AUDIENCE_FILTER];

const LINK_AUDIENCE_VALUES = new Set<LinkRoomAudienceFilter>(
  Object.values(LINK_AUDIENCE_FILTER),
);

export const LINK_FACET_KEYS = {
  linkType: "linkType",
  dataroomAudience: "lAud",
  status: "lSta",
  expiration: "lExp",
  allowDownload: "lDl",
  allowListQuery: "lAllow",
  blockListQuery: "lBlock",
  advanced: "lAdv",
  domain: "lDm",
} as const;

/** Facet value for links that use the default (no custom domain). */
export const LINK_DEFAULT_DOMAIN_VALUE = "default";

/** Advanced filter tokens, carried as a single URL array `lAdv`. */
export const LINK_ADVANCED_FILTER = {
  PASSWORD_HAS: "pwd:has",
  PASSWORD_NONE: "pwd:none",
  EMAIL_REQUIRED_ON: "email:on",
  EMAIL_REQUIRED_OFF: "email:off",
  EMAIL_AUTH_ON: "email_auth:on",
  EMAIL_AUTH_OFF: "email_auth:off",
  AGREEMENT_ON: "agr:on",
  AGREEMENT_OFF: "agr:off",
  WATERMARK_ON: "wm:on",
  WATERMARK_OFF: "wm:off",
  SCREENSHOT_ON: "scr:on",
  SCREENSHOT_OFF: "scr:off",
} as const;

export type LinkAdvancedToken =
  (typeof LINK_ADVANCED_FILTER)[keyof typeof LINK_ADVANCED_FILTER];

const LINK_ADVANCED_FILTER_VALUES = new Set<string>(
  Object.values(LINK_ADVANCED_FILTER),
);

export type LinkAdvancedFilters = {
  password?: Array<"has" | "none"> | undefined;
  emailRequired?: Array<"on" | "off"> | undefined;
  emailAuthenticated?: Array<"on" | "off"> | undefined;
  agreement?: Array<"on" | "off"> | undefined;
  watermark?: Array<"on" | "off"> | undefined;
  screenshot?: Array<"on" | "off"> | undefined;
};

type LinkAdvancedGroupToken = "has" | "none" | "on" | "off";

const LINK_FILTER_TO_GROUP: Record<
  LinkAdvancedToken,
  { key: keyof LinkAdvancedFilters; token: LinkAdvancedGroupToken }
> = {
  [LINK_ADVANCED_FILTER.PASSWORD_HAS]: { key: "password", token: "has" },
  [LINK_ADVANCED_FILTER.PASSWORD_NONE]: { key: "password", token: "none" },
  [LINK_ADVANCED_FILTER.EMAIL_REQUIRED_ON]: {
    key: "emailRequired",
    token: "on",
  },
  [LINK_ADVANCED_FILTER.EMAIL_REQUIRED_OFF]: {
    key: "emailRequired",
    token: "off",
  },
  [LINK_ADVANCED_FILTER.EMAIL_AUTH_ON]: {
    key: "emailAuthenticated",
    token: "on",
  },
  [LINK_ADVANCED_FILTER.EMAIL_AUTH_OFF]: {
    key: "emailAuthenticated",
    token: "off",
  },
  [LINK_ADVANCED_FILTER.AGREEMENT_ON]: { key: "agreement", token: "on" },
  [LINK_ADVANCED_FILTER.AGREEMENT_OFF]: { key: "agreement", token: "off" },
  [LINK_ADVANCED_FILTER.WATERMARK_ON]: { key: "watermark", token: "on" },
  [LINK_ADVANCED_FILTER.WATERMARK_OFF]: { key: "watermark", token: "off" },
  [LINK_ADVANCED_FILTER.SCREENSHOT_ON]: { key: "screenshot", token: "on" },
  [LINK_ADVANCED_FILTER.SCREENSHOT_OFF]: { key: "screenshot", token: "off" },
};

function appendAdvancedGroupedToken(
  grouped: LinkAdvancedFilters,
  mapping: (typeof LINK_FILTER_TO_GROUP)[LinkAdvancedToken],
): void {
  const { key, token } = mapping;
  if (key === "password") {
    const prev = grouped[key] ?? [];
    grouped[key] = [...prev, token as "has" | "none"];
    return;
  }
  const prev = grouped[key] ?? [];
  grouped[key] = [...prev, token as "on" | "off"];
}

export function linkAdvancedFilters(
  values: string[],
): LinkAdvancedToken[] | undefined {
  const parsed = values.filter((value): value is LinkAdvancedToken =>
    LINK_ADVANCED_FILTER_VALUES.has(value),
  );
  return parsed.length > 0 ? parsed : undefined;
}

export function groupLinkAdvFilters(
  values: LinkAdvancedToken[] | undefined,
): LinkAdvancedFilters | undefined {
  if (!values?.length) return undefined;

  const grouped: LinkAdvancedFilters = {};
  for (const value of values) {
    const mapping = LINK_FILTER_TO_GROUP[value];
    appendAdvancedGroupedToken(grouped, mapping);
  }

  return grouped;
}

export function hasLinkAdvancedFilters(
  filters: LinkAdvancedFilters | undefined,
): boolean {
  if (!filters) return false;
  return Boolean(
    filters.password?.length ||
    filters.emailRequired?.length ||
    filters.emailAuthenticated?.length ||
    filters.agreement?.length ||
    filters.watermark?.length ||
    filters.screenshot?.length,
  );
}

export function encodeLinkAdvFilters(
  grouped: LinkAdvancedFilters,
): LinkAdvancedToken[] {
  const values: LinkAdvancedToken[] = [];
  const pushHasNone = (
    tokens: Array<"has" | "none"> | undefined,
    has: LinkAdvancedToken,
    none: LinkAdvancedToken,
  ) => {
    if (tokens?.includes("has")) values.push(has);
    if (tokens?.includes("none")) values.push(none);
  };
  const pushOnOff = (
    tokens: Array<"on" | "off"> | undefined,
    on: LinkAdvancedToken,
    off: LinkAdvancedToken,
  ) => {
    if (tokens?.includes("on")) values.push(on);
    if (tokens?.includes("off")) values.push(off);
  };

  pushHasNone(
    grouped.password,
    LINK_ADVANCED_FILTER.PASSWORD_HAS,
    LINK_ADVANCED_FILTER.PASSWORD_NONE,
  );
  pushOnOff(
    grouped.emailRequired,
    LINK_ADVANCED_FILTER.EMAIL_REQUIRED_ON,
    LINK_ADVANCED_FILTER.EMAIL_REQUIRED_OFF,
  );
  pushOnOff(
    grouped.emailAuthenticated,
    LINK_ADVANCED_FILTER.EMAIL_AUTH_ON,
    LINK_ADVANCED_FILTER.EMAIL_AUTH_OFF,
  );
  pushOnOff(
    grouped.agreement,
    LINK_ADVANCED_FILTER.AGREEMENT_ON,
    LINK_ADVANCED_FILTER.AGREEMENT_OFF,
  );
  pushOnOff(
    grouped.watermark,
    LINK_ADVANCED_FILTER.WATERMARK_ON,
    LINK_ADVANCED_FILTER.WATERMARK_OFF,
  );
  pushOnOff(
    grouped.screenshot,
    LINK_ADVANCED_FILTER.SCREENSHOT_ON,
    LINK_ADVANCED_FILTER.SCREENSHOT_OFF,
  );

  return values;
}

function parseAllowedValues<T extends string>(
  values: string[],
  allowed: ReadonlySet<T>,
): T[] | undefined {
  const parsed = values.filter((value): value is T => allowed.has(value as T));
  return parsed.length > 0 ? parsed : undefined;
}

export function parseLinkStatusFilters(
  values: string[],
): LinkStatusFilter[] | undefined {
  return parseAllowedValues(values, LINK_STATUS_VALUES);
}

export function linkExpirationFilters(
  values: string[],
): LinkExpiresFilter[] | undefined {
  return parseAllowedValues(values, LINK_EXPIRATION_VALUES);
}

export function linkDownloadFilters(
  values: string[],
): LinkDownloadFilter[] | undefined {
  return parseAllowedValues(values, LINK_ALLOW_DOWNLOAD_VALUES);
}

export function linkAudienceFilters(
  values: string[],
): LinkRoomAudienceFilter[] | undefined {
  return parseAllowedValues(values, LINK_AUDIENCE_VALUES);
}

export function parseLinkDomainFilters(values: string[]): string[] | undefined {
  const parsed = values.flatMap((value) => {
    const trimmed = value.trim();
    return trimmed ? [trimmed] : [];
  });
  return parsed.length > 0 ? parsed : undefined;
}
