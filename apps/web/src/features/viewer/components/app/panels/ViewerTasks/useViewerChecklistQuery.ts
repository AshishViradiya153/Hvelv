"use client";

import { useQuery } from "@tanstack/react-query";

import type { ViewerChecklist } from "@/features/datarooms";
import { toRequestError } from "@/lib/api/clientErrors";

function viewerChecklistQueryKey(linkId: string, viewerId?: string | null) {
  return ["viewer-checklist", linkId, viewerId ?? "anon"] as const;
}

async function fetchChecklist(
  linkId: string,
  init?: RequestInit,
): Promise<ViewerChecklist> {
  const res = await fetch(`/api/file-request/${linkId}/requests`, {
    credentials: "include",
    ...init,
  });
  if (!res.ok) {
    throw await toRequestError(res, "checklist_load_failed");
  }
  const body: unknown = await res.json();
  if (typeof body !== "object" || body === null) {
    throw new Error("Invalid checklist response");
  }
  return body as ViewerChecklist;
}

export function useViewerChecklistQuery(args: {
  linkId: string;
  viewerId?: string | null | undefined;
  enabled?: boolean | undefined;
}) {
  const { linkId, viewerId = null, enabled = true } = args;
  return useQuery({
    queryKey: viewerChecklistQueryKey(linkId, viewerId),
    queryFn: ({ signal }) => fetchChecklist(linkId, { signal }),
    enabled: enabled && Boolean(linkId),
    staleTime: 30_000,
    gcTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });
}
