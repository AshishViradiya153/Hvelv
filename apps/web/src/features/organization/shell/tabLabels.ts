"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { z } from "zod";

import { targetKey } from "@/features/organization/shell/tabTarget";
import {
  needsLabel,
  type ResolvedLabel,
  type Tab,
} from "@/features/organization/shell/types";
import { isAbortError } from "@/lib/api/clientErrors";
import { fetcherSchema } from "@/lib/fetcher";
import { shouldRetry } from "@/lib/query/retry";
import { apiWorkbenchLabelsUrl } from "@/lib/utils/routes/apiRoutes";

/** Only unresolved/stale targets are requested; filter and reducer protect fresh labels from races. */

type LabelResponse = {
  labels?:
    | Record<string, { name?: string | undefined; icon?: string | undefined }>
    | undefined;
};

const labelResponseSchema = z
  .looseObject({
    data: z.looseObject({
      labels: z
        .record(
          z.string(),
          z.object({
            name: z.string().optional(),
            icon: z.string().optional(),
          }),
        )
        .optional(),
    }),
  })
  .transform((v) => v.data);

type ApplyLabels = (labels: Record<string, ResolvedLabel>) => void;

const RETRY_BASE_DELAY_MS = 1_000;

function collectIds(tabs: Tab[]) {
  const documentIds = new Set<string>();
  const folderIds = new Set<string>();
  const linkIds = new Set<string>();

  for (const tab of tabs) {
    switch (tab.target.kind) {
      case "document":
        documentIds.add(tab.target.documentId);
        break;
      case "org-folder":
      case "personal-folder":
      case "dataroom-folder":
        folderIds.add(tab.target.folderId);
        break;
      case "link":
        linkIds.add(tab.target.linkId);
        break;
    }
  }

  return {
    documentIds: [...documentIds].sort(),
    folderIds: [...folderIds].sort(),
    linkIds: [...linkIds].sort(),
  };
}

/** Folders and room documents resolve in dataroom scope, so they group by room. */
function scopeKeyFor(tab: Tab): string {
  return tab.target.kind === "dataroom-folder"
    ? tab.target.dataroomId
    : tab.target.kind === "document"
      ? (tab.target.dataroomId ?? "")
      : "";
}

function groupNeedingLabels(tabs: Tab[]): Map<string, Tab[]> {
  const byScope = new Map<string, Tab[]>();
  for (const tab of tabs) {
    if (!needsLabel(tab.label)) continue;
    const scope = scopeKeyFor(tab);
    const bucket = byScope.get(scope);
    if (bucket) bucket.push(tab);
    else byScope.set(scope, [tab]);
  }
  return byScope;
}

function toResolvedLabels(
  labels: LabelResponse["labels"],
): Record<string, ResolvedLabel> {
  const resolved: Record<string, ResolvedLabel> = {};
  for (const [key, value] of Object.entries(labels ?? {})) {
    const name = value.name?.trim();
    if (!name) continue;
    const icon = value.icon?.trim();
    resolved[key] = icon ? { name, icon } : { name };
  }
  return resolved;
}

function waitForRetry(failures: number, signal: AbortSignal): Promise<void> {
  const delay = RETRY_BASE_DELAY_MS * 2 ** failures;
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve();
      return;
    }
    const timer = setTimeout(finish, delay);
    signal.addEventListener("abort", finish, { once: true });

    function finish() {
      clearTimeout(timer);
      signal.removeEventListener("abort", finish);
      resolve();
    }
  });
}

async function resolveScope(params: {
  scope: string;
  ids: ReturnType<typeof collectIds>;
  signal: AbortSignal;
  apply: ApplyLabels;
}): Promise<void> {
  const { scope, ids, signal, apply } = params;
  let failures = 0;
  const wasAborted = (): boolean => signal.aborted;

  for (;;) {
    try {
      const data = await fetcherSchema(
        apiWorkbenchLabelsUrl({ dataroomId: scope || undefined, ...ids }),
        labelResponseSchema,
        { signal },
      );
      if (signal.aborted) return;
      const resolved = toResolvedLabels(data.labels);
      if (Object.keys(resolved).length > 0) apply(resolved);
      return;
    } catch (error) {
      if (signal.aborted || isAbortError(error)) return;
      if (!shouldRetry(failures, error)) return;
      await waitForRetry(failures, signal);
      if (wasAborted()) return;
      failures += 1;
    }
  }
}

export function useTabLabelResolver(input: {
  sessionKey: string | null;
  tabs: Tab[];
  applyLabels: ApplyLabels;
}) {
  const { sessionKey, tabs, applyLabels } = input;

  const tabsRef = useRef(tabs);
  useLayoutEffect(() => {
    tabsRef.current = tabs;
  }, [tabs]);

  const applyLabelsRef = useRef(applyLabels);
  useLayoutEffect(() => {
    applyLabelsRef.current = applyLabels;
  }, [applyLabels]);

  // Only tabs that need a label drive requests; a fresh resolved label changing
  // (a rename) must not trigger a refetch.
  const labelSignature = tabs
    .filter((tab) => needsLabel(tab.label))
    .map((tab) => `${targetKey(tab.target)}@${scopeKeyFor(tab)}`)
    .sort()
    .join("|");

  const inFlight = useRef<Map<string, symbol>>(new Map());
  const controllerRef = useRef<AbortController | null>(null);

  // One controller per user/org session: a superseded batch is aborted, but a
  // batch that finishes while another scope resolves is still allowed to land.
  useEffect(() => {
    if (!sessionKey) return;
    const controller = new AbortController();
    controllerRef.current = controller;
    inFlight.current.clear();
    return () => {
      controller.abort();
      if (controllerRef.current === controller) controllerRef.current = null;
    };
  }, [sessionKey]);

  useEffect(() => {
    const controller = controllerRef.current;
    if (!sessionKey || !controller) return;
    if (!labelSignature) return;

    for (const [scope, scopedTabs] of groupNeedingLabels(tabsRef.current)) {
      const ids = collectIds(scopedTabs);
      const requestKey = JSON.stringify([scope, ids]);
      if (inFlight.current.has(requestKey)) continue;
      const token = Symbol(requestKey);
      inFlight.current.set(requestKey, token);

      void resolveScope({
        scope,
        ids,
        signal: controller.signal,
        apply: (labels) => applyLabelsRef.current(labels),
      })
        .catch(() => {
          // Best-effort chrome: a failed batch keeps the explicit fallback
          // label and is retried on the next unresolved-set change.
        })
        .finally(() => {
          if (inFlight.current.get(requestKey) === token) {
            inFlight.current.delete(requestKey);
          }
        });
    }
  }, [sessionKey, labelSignature]);
}
