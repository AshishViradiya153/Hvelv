import "server-only";

import type { ReactNode } from "react";
import { headers } from "next/headers";
import type { Messages } from "@lingui/core";

import type { AppLocale } from "@hvelv/shared/lib/i18n/appLocales";

import { getServerSession } from "@/features/auth/server/session/core/getSessionServer";
import {
  shouldSkipServerSessionSeed,
  SKIP_SESSION_SEED_HEADER,
} from "@/features/auth/shared/core/authRoutes";

import { ClientProviders } from "./ClientProviders";

type LinguiProps = { locale: AppLocale; messages: Messages };

export async function ServerProviders({
  children,
  lingui,
}: {
  children: ReactNode;
  lingui: LinguiProps;
}) {
  const headerList = await headers();
  const nonce = headerList.get("x-nonce") ?? undefined;
  const skipSessionSeed = shouldSkipServerSessionSeed(
    headerList.get(SKIP_SESSION_SEED_HEADER),
  );
  // Seed here so the first client render has the session (no /get-session call); skipped routes keep the fetch.
  // Strip bearer/IP/UA at this boundary — they never enter RSC HTML (httpOnly cookie is the only copy).
  const rawSession = skipSessionSeed ? undefined : await getServerSession();
  const initialSession = rawSession
    ? {
        ...rawSession,
        session: {
          ...rawSession.session,
          token: "",
          ipAddress: null,
          userAgent: null,
        },
      }
    : skipSessionSeed
      ? undefined
      : null;

  return (
    <ClientProviders
      lingui={lingui}
      nonce={nonce}
      initialSession={initialSession}
    >
      {children}
    </ClientProviders>
  );
}
