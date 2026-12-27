import { passkeyClient } from "@better-auth/passkey/client";
import {
  emailOTPClient,
  inferAdditionalFields,
  lastLoginMethodClient,
  organizationClient,
  twoFactorClient,
} from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

import type { Auth } from "@/features/auth/server/core/auth.ts";
import { buildTwoFactorUrl } from "@/features/auth/shared/core/authRoutes.ts";
import { safeReturnToParam } from "@/features/auth/shared/flows/safeRedirect.ts";
import { betterAuthRoles } from "@/features/auth/shared/roles/betterAuthRoles";
import { getAppOrigin } from "@/lib/env/envAccessors";

function resolveAuthBaseURL(): string | undefined {
  if (typeof window !== "undefined") return window.location.origin;
  return process.env["NEXT_PUBLIC_APP_URL"] ? getAppOrigin() : undefined;
}

export const authClient = createAuthClient({
  baseURL: resolveAuthBaseURL(),
  plugins: [
    inferAdditionalFields<Auth>(),
    organizationClient(betterAuthRoles),
    emailOTPClient(),
    lastLoginMethodClient(),
    passkeyClient(),
    twoFactorClient({
      onTwoFactorRedirect() {
        if (typeof window === "undefined") return;
        const params = new URLSearchParams(window.location.search);
        const returnTo = safeReturnToParam(params.get("returnTo")) ?? "/";
        window.location.href = buildTwoFactorUrl({ returnTo });
      },
    }),
  ],
});

export const {
  signIn,
  signUp,
  signOut,
  changeEmail,
  listAccounts,
  sendVerificationEmail,
  requestPasswordReset,
} = authClient;

export function refreshSession() {
  const snap = authClient.$store.atoms["session"]?.["get"]?.() as
    | {
        refetch?:
          | ((params?: {
              query?: { disableCookieCache?: boolean | undefined } | undefined;
            }) => Promise<unknown>)
          | undefined;
      }
    | undefined;

  if (typeof snap?.refetch === "function") {
    return snap.refetch({ query: { disableCookieCache: true } });
  }

  return authClient.getSession({ query: { disableCookieCache: true } });
}

export type Session = typeof authClient.$Infer.Session;
export type Organization = typeof authClient.$Infer.Organization;
