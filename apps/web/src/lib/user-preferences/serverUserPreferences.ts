import { getSessionIfCookie } from "@/features/auth/server/session/core/getSessionServer";

import "server-only";

import { cache } from "react";
import { unstable_cache } from "next/cache";

import { db } from "@hvelv/db";

export type ServerPrefsFields = {
  timezone: string | null;
  language: string | null;
};

async function readPreferencesFromDb(
  userId: string,
): Promise<ServerPrefsFields | null> {
  const prefs = await db.query.UserPreferences.findFirst({
    columns: { timezone: true, language: true },
    where: { userId },
  });

  return prefs ?? null;
}

// Short-lived per-user cache: the DB must not block the HTML shell; locale changes mirror to the cookie on the client.
const cachedPreferences = unstable_cache(
  readPreferencesFromDb,
  ["server-user-preferences"],
  { revalidate: 60 },
);

export const serverPrefsFields = cache(
  async (): Promise<ServerPrefsFields | null> => {
    // Cookie gate first: unauthenticated pages never touch the session or DB.
    const session = await getSessionIfCookie();
    if (!session?.user.id) return null;

    return cachedPreferences(session.user.id);
  },
);
