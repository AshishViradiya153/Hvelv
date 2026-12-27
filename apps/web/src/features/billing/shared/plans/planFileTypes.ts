import type { Body, Meta, Uppy, UppyFile } from "@uppy/core";

import { PLAN_ORDER, type PlanKey } from "@hvelv/stripe/catalog";

import {
  FILE_CATEGORIES,
  getExtensionFromMime,
  getExtensionsForCategory,
  type FileCategory,
} from "@/lib/constants/fileTypes";
import { defined } from "@/lib/defined";
import { getFileExtension } from "@/lib/utils/file/fileHelpers";
import { toUppyAllowedFileTypes } from "@/lib/utils/upload/uppyLimits";

/** File types each plan may upload (shared by client gates and copy). */
const PLAN_CATEGORIES: Record<PlanKey, readonly FileCategory[]> = {
  personal: ["pdf", "docs", "slides", "image"],
  pro: ["pdf", "docs", "slides", "image", "sheet", "audio", "video"],
  business: FILE_CATEGORIES,
  businessPlus: FILE_CATEGORIES,
  advanced: FILE_CATEGORIES,
};
/** Bare lowercase extension; tolerates dotted inputs defensively. */
function bareExtension(ext: string): string {
  return ext.trim().toLowerCase().replace(/^\.+/, "");
}
function extensionsFor(categories: readonly FileCategory[]): readonly string[] {
  const extensions = new Set<string>();
  for (const category of categories) {
    for (const ext of getExtensionsForCategory(category)) {
      const bare = bareExtension(ext);
      if (bare) extensions.add(bare);
    }
  }
  return Array.from(extensions).sort();
}
const PLAN_EXTS: Record<PlanKey, readonly string[]> = {
  personal: extensionsFor(PLAN_CATEGORIES.personal),
  pro: extensionsFor(PLAN_CATEGORIES.pro),
  business: extensionsFor(PLAN_CATEGORIES.business),
  businessPlus: extensionsFor(PLAN_CATEGORIES.businessPlus),
  advanced: extensionsFor(PLAN_CATEGORIES.advanced),
};
/** Fail closed: no usable plan means no uploads; falling back to `personal` would grant free-tier types. */
export function planExtensions(
  planKey: PlanKey | null | undefined,
): readonly string[] {
  if (planKey == null || !(planKey in PLAN_EXTS)) return [];
  return PLAN_EXTS[planKey];
}
export function allPlanExtensions(): readonly string[] {
  const extensions = new Set<string>();
  for (const planExtensions of Object.values(PLAN_EXTS)) {
    for (const ext of planExtensions) extensions.add(ext);
  }
  return [...extensions].sort();
}
export function intersectExtensions(
  plan: readonly string[],
  extra?: readonly string[] | null,
): string[] {
  const barePlan = [
    ...new Set(plan.map(bareExtension).filter((e) => e.length > 0)),
  ];
  if (!extra?.length) return barePlan;
  const set = new Set(barePlan);
  const result: string[] = [];
  const seen = new Set<string>();
  for (const e of extra) {
    const bare = bareExtension(e);
    if (bare && set.has(bare) && !seen.has(bare)) {
      seen.add(bare);
      result.push(bare);
    }
  }
  return result;
}
function extensionSet(extensions: readonly string[]): ReadonlySet<string> {
  return new Set(extensions.map(bareExtension).filter((e) => e.length > 0));
}
export function isFileAllowedByExtensions(
  file: {
    name: string;
    type?: string | null | undefined;
  },
  allowed: ReadonlySet<string> | readonly string[],
): boolean {
  // Normalize either form so a dotted/uppercase caller list cannot
  // silently fail every file.
  const set = extensionSet(
    Array.isArray(allowed) ? allowed : Array.from(allowed),
  );
  if (set.size === 0) return false;
  const ext = getFileExtension(file.name);
  if (ext && set.has(ext)) return true;
  if (!ext && file.type) {
    const fromMime = getExtensionFromMime(file.type)?.toLowerCase();
    if (fromMime && set.has(fromMime)) return true;
  }
  return false;
}
function minPlanForFile(file: {
  name: string;
  type?: string | null | undefined;
}): PlanKey {
  for (const key of PLAN_ORDER) {
    if (isFileAllowedByExtensions(file, PLAN_EXTS[key])) return key;
  }
  return "business";
}
type PlanFileMode = "dashboard" | "viewer";
export type PlanFileMsgs = {
  singleTitle: string;
  singleDescription?: string | undefined;
  batchTitle: (count: number) => string;
  batchDescription?: string | undefined;
};
type PlanFileGateOptions = {
  extensions: readonly string[];
  mode: PlanFileMode;
  messages: PlanFileMsgs;
  onUpgrade?: ((recPlanKey: PlanKey) => void) | undefined;
  onToast: (title: string, description?: string) => void;
};
export function setupPlanFileGate<M extends Meta, B extends Body>(
  uppy: Uppy<M, B>,
  opts: PlanFileGateOptions,
): () => void {
  const allowed = extensionSet(opts.extensions);
  uppy.setOptions({
    restrictions: {
      ...uppy.opts.restrictions,
      allowedFileTypes: toUppyAllowedFileTypes(opts.extensions),
    },
  });
  const onFilesAdded = (added: UppyFile<M, B>[]) => {
    if (added.length === 0) return;
    const blocked = added.filter(
      (file) =>
        !isFileAllowedByExtensions(
          { name: file.name, type: file.type },
          allowed,
        ),
    );
    if (blocked.length === 0) return;
    for (const file of blocked) {
      uppy.removeFile(file.id);
    }
    if (
      opts.mode === "dashboard" &&
      blocked.length === 1 &&
      added.length === 1 &&
      opts.onUpgrade
    ) {
      opts.onUpgrade(
        minPlanForFile({
          name: defined(blocked[0]).name,
          type: defined(blocked[0]).type,
        }),
      );
      return;
    }
    if (blocked.length === 1) {
      opts.onToast(opts.messages.singleTitle, opts.messages.singleDescription);
      return;
    }
    opts.onToast(
      opts.messages.batchTitle(blocked.length),
      opts.messages.batchDescription,
    );
  };
  uppy.on("files-added", onFilesAdded);
  return () => {
    uppy.off("files-added", onFilesAdded);
  };
}
