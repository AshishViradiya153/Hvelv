"use client";

import { toast } from "sonner";

import { refreshSession } from "@/features/auth";
import { orgFetch } from "@/lib/fetcher";
import { clearClientCaches } from "@/lib/query/client";

async function setActive(organizationId: string): Promise<Response> {
  return orgFetch("/api/organization/set-active", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ organizationId }),
  });
}

export async function activateOrg(
  organizationId: string,
  failureMessage: string,
): Promise<boolean> {
  let response = await setActive(organizationId);

  if (response.status === 401) {
    await refreshSession().catch(() => {});
    response = await setActive(organizationId);
  }

  if (response.ok) {
    // Org switch must not render the previous org's cached data under the new
    // org's frame; drop in-memory + IDB caches now, reload happens via nav.
    await clearClientCaches().catch(() => {});
    return true;
  }

  toast.error(failureMessage);
  if (response.status === 401) window.location.replace("/log-in");
  return false;
}
