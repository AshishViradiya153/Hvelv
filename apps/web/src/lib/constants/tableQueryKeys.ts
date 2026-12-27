export const QUERY_KEYS = {
  folders: {
    page: "fp",
    perPage: "fpp",
    sort: "fSt",
    name: "fNm",
    createdFrom: "fCf",
    createdTo: "fCt",
  },
  content: {
    page: "cp",
    perPage: "cpp",
    sort: "cSt",
    name: "cNm",
    createdFrom: "cCf",
    createdTo: "cCt",
  },
  documents: {
    page: "dp",
    perPage: "dpp",
    sort: "dSt",
    name: "dNm",
    createdFrom: "dCf",
    createdTo: "dCt",
    user: "dUId",
    dataroom: "dDr",
    uploadedBy: "dUp",
    types: "dTp",
    viewStatus: "dVs",
    linkStatus: "dLs",
    agreement: "dAg",
    library: "dLv",
  },
  links: {
    createdFrom: "lCf",
    createdTo: "lCt",
    expiresFrom: "lEf",
    expiresTo: "lEt",
  },
  documentVisits: {
    page: "visitsPage",
    createdFrom: "vCf",
    createdTo: "vCt",
    verifiedOnly: "vVo",
    viewer: "vVw",
    downloaded: "vsDl",
    agreement: "vsAg",
    internal: "vsInt",
    roomId: "vsRoom",
  },
  documentAnalytics: {
    createdFrom: "daCf",
    createdTo: "daCt",
    viewerEmails: "daVe",
    verifiedOnly: "daVo",
    roomId: "daRoom",
  },
  /** Independent filter scope for the document insights charts. */
  documentInsights: {
    createdFrom: "diCf",
    createdTo: "diCt",
    viewerEmails: "diVe",
    verifiedOnly: "diVo",
    roomId: "diRoom",
  },
  viewers: {
    page: "page",
    perPage: "perPage",
    sort: "viewersSort",
    createdFrom: "vcLf",
    createdTo: "vcLt",
    verifiedOnly: "vcVo",
    downloaded: "vDl",
    invited: "vInv",
    internal: "vInt",
    room: "vRm",
  },
  agreements: {
    createdFrom: "agCf",
    createdTo: "agCt",
    owner: "agOwn",
    hasLinks: "agHl",
  },
} as const;

export const AUDIT_VIEWER_VERIFIED = "davVo";
export const AUDIT_LOG_VERIFIED = "dalVo";
export const AUDIT_VIEWER_LOG_VERIFIED = "davlVo";
export const AUDIT_LOG_CURSOR_KEY = "alVc";
export const GROUP_VIEWERS_CURSOR_KEY = "gvVc";

export function linkVerifiedKey(linkId: string): string {
  return `lvVo_${linkId}`;
}

export function lvKeys(linkId: string) {
  return {
    page: `linkVisitsPage_${linkId}`,
    perPage: `linkVisitsPerPage_${linkId}`,
    sort: `linkVisitsSort_${linkId}`,
    viewer: `lvVw_${linkId}`,
  } as const;
}

export function rvKeys(linkId: string) {
  return {
    page: `rvPage_${linkId}`,
    perPage: `rvPerPage_${linkId}`,
    sort: `rvSort_${linkId}`,
    viewer: `rvVw_${linkId}`,
    verified: `rvVo_${linkId}`,
    cursor: `rvVc_${linkId}`,
  } as const;
}

export function visitDocsCursorKey(viewId: string): string {
  return `drvdVc_${viewId}`;
}

export const COLLECT_VERIFIED_KEY = "cvVo";

export function cvVerifiedKey(linkId?: string): string {
  return linkId ? `cvVo_${linkId}` : COLLECT_VERIFIED_KEY;
}

export function cvKeys(linkId?: string) {
  const prefix = linkId ? `cv_${linkId}` : "cv";
  return {
    page: `${prefix}Page`,
    perPage: `${prefix}PerPage`,
    sort: `${prefix}Sort`,
    viewer: linkId ? `cvVw_${linkId}` : "cvVw",
  } as const;
}

export type QueryTarget = keyof typeof QUERY_KEYS;

export function getTableQueryKeys(
  target: Exclude<
    QueryTarget,
    | "links"
    | "documentVisits"
    | "documentAnalytics"
    | "documentInsights"
    | "agreements"
  >,
) {
  const keys = QUERY_KEYS[target];
  return {
    page: keys.page,
    perPage: keys.perPage,
    sort: keys.sort,
  };
}
