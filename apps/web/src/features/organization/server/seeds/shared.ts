import "server-only";

import { cache } from "react";
import { notFound } from "next/navigation";

import { contentScopeForRole } from "@/features/auth";
import { getServerSession } from "@/features/auth/server";
import { getRoom } from "@/features/content/server";
import { seedOrgLayout } from "@/features/organization/server/seeds/seedOrgLayout";
import { isUuid } from "@/lib/utils/isUuid";

export type RoomRequestLoad = {
  hasSession: boolean;
  organization: Awaited<ReturnType<typeof seedOrgLayout>>["organization"];
  room: Awaited<ReturnType<typeof getRoom>>;
};

/** Non-UUID URL ids can match no row. */
export function requireUuidParam(id: string | null | undefined): void {
  if (id != null && !isUuid(id)) notFound();
}

/** One room load per request (React cache dedupe). */
export const loadRoomForRequestCached = cache(
  async (slug: string, id: string): Promise<RoomRequestLoad> => {
    requireUuidParam(id);
    const layout = await seedOrgLayout(slug);
    if (!layout.hasSession || !layout.organization) {
      return {
        hasSession: layout.hasSession,
        organization: layout.organization,
        room: null,
      };
    }

    const session = await getServerSession();
    if (!session?.user.id) {
      return {
        hasSession: true,
        organization: layout.organization,
        room: null,
      };
    }
    const scope = contentScopeForRole(layout.organization.userRole);
    const room = await getRoom(
      id,
      layout.organization.id,
      scope === "ALL" ? undefined : session.user.id,
    );
    // Mirror the REST gateway gate (dataroomOwnership): exclusion alone is
    // this, every seed below serializes room content to non-owners.
    const visibleRoom = room;
    return {
      hasSession: true,
      organization: layout.organization,
      room: visibleRoom,
    };
  },
);

export const CONTACTS_SEED_ACTIVE_TABS = new Set(["active", "all"]);

export const NOTIF_SEED_SAFE_PARAMS = new Set(["view", "filter", "category"]);
