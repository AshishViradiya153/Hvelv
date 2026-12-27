import "server-only";

import type {
  PermEffective,
  StoredFlags,
} from "@/features/sharing/shared/permissions/permsTypes";

export type NodePerm = {
  linkRow: { canView: boolean; canDownload: boolean } | null | undefined;
  groupRow: { canView: boolean; canDownload: boolean } | null | undefined;
  audienceType: "GENERAL" | "GROUP" | "TEAM";
  linkAllowDownload: boolean;
  downloadOnly: boolean;
  isPreview?: boolean | undefined;
};

function toFlags(
  row: { canView: boolean; canDownload: boolean } | null | undefined,
): StoredFlags {
  return storedFromRow(row);
}

export function resolveNodePerm(input: NodePerm): PermEffective {
  // TEAM ignores group rows; GROUP uses them only without a link row.
  const linkPermission = toFlags(input.linkRow);
  const groupPermission =
    input.audienceType === "GROUP"
      ? toFlags(input.groupRow)
      : { ...DEFAULT_STORED, hasRow: false as const };

  const effective = docEffectivePerm({
    downloadOnly: input.downloadOnly,
    linkPermission,
    groupPermission,
    audienceType: input.audienceType,
    linkAllowDownload: input.linkAllowDownload,
  });

  if (input.isPreview) {
    return {
      canView: effective.canView,
      canDownload: false,
      source: effective.source,
    };
  }
  return effective;
}

export type FlagRow = { canView: boolean; canDownload: boolean };

/** OR-with-default: missing rows default, present rows never do (an explicit
 *  deny is not widened); download counts only under view. */
export function aggregateFlags(
  rows: readonly (FlagRow | null | undefined)[],
  options: {
    defaultView: boolean;
    defaultDownload: boolean;
    /** Target aggregation treats an empty list as a row-less default. */
    defaultsWhenEmpty?: boolean | undefined;
  },
): { canView: boolean; canDownload: boolean; hasRow: boolean } {
  let canView = false;
  let canDownload = false;
  let hasRow = false;
  for (const row of rows) {
    const flags = row ?? {
      canView: options.defaultView,
      canDownload: options.defaultDownload,
    };
    if (row) hasRow = true;
    canView = canView || flags.canView;
    canDownload = canDownload || (flags.canView && flags.canDownload);
  }
  if (!hasRow && rows.length === 0 && options.defaultsWhenEmpty) {
    return {
      canView: options.defaultView,
      canDownload: options.defaultDownload,
      hasRow: false,
    };
  }
  return { canView, canDownload, hasRow };
}

/** OR across a document's placements, keeping the row-less default
 *  (viewable, download off): the permission grid must show what enforcement
 *  resolves, not only the placements that happen to carry a stored row. */
export function aggregatePlacementFlags(
  byNode: ReadonlyMap<string, { canView: boolean; canDownload: boolean }>,
  nodeIds: readonly string[],
): { canView: boolean; canDownload: boolean; hasRow: boolean } {
  return aggregateFlags(
    nodeIds.map((nodeId) => byNode.get(nodeId) ?? null),
    { defaultView: true, defaultDownload: false },
  );
}

export type PermResolveIn = {
  downloadOnly: boolean;
  linkPermission: StoredFlags;
  groupPermission: StoredFlags | null;
  audienceType: "GENERAL" | "GROUP" | "TEAM";
  linkAllowDownload: boolean;
};

const DEFAULT_STORED: Omit<StoredFlags, "hasRow"> = {
  canView: true,
  canDownload: false,
};

export function storedFromRow(
  row: { canView: boolean; canDownload: boolean } | null | undefined,
): StoredFlags {
  if (!row) {
    return { ...DEFAULT_STORED, hasRow: false };
  }
  return {
    canView: row.canView,
    canDownload: row.canDownload,
    hasRow: true,
  };
}

export function docEffectivePerm(params: PermResolveIn): PermEffective {
  if (params.linkPermission.hasRow) {
    if (params.downloadOnly) {
      // An explicit view deny wins even over a download grant: download
      // without view is meaningless, and download-only must not override it.
      if (!params.linkPermission.canView) {
        return {
          canView: false,
          canDownload: false,
          source: "link_permission",
        };
      }
      return {
        canView: true,
        canDownload: true,
        source: "download_only",
      };
    }
    if (!params.linkPermission.canView) {
      return { canView: false, canDownload: false, source: "link_permission" };
    }
    return {
      canView: true,
      canDownload: params.linkPermission.canDownload,
      source: "link_permission",
    };
  }

  if (params.audienceType === "GROUP" && params.groupPermission?.hasRow) {
    if (params.downloadOnly) {
      // Same deny-wins rule as a link row: a group deny on view is final.
      if (!params.groupPermission.canView) {
        return {
          canView: false,
          canDownload: false,
          source: "group_permission",
        };
      }
      return {
        canView: true,
        canDownload: true,
        source: "download_only",
      };
    }
    if (!params.groupPermission.canView) {
      return { canView: false, canDownload: false, source: "group_permission" };
    }
    return {
      canView: true,
      canDownload: params.groupPermission.canDownload,
      source: "group_permission",
    };
  }

  // Row-less nodes inherit the toggle; a row elsewhere never cliffs them.
  // downloadOnly has no preview, so viewable stays downloadable.
  if (params.downloadOnly) {
    return { canView: true, canDownload: true, source: "download_only" };
  }
  const canDownload = params.linkAllowDownload;
  return {
    canView: true,
    canDownload,
    source: canDownload ? "link_allow_download" : "default",
  };
}
