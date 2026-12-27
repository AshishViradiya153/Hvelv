"use client";

import { useCallback, useRef, useState } from "react";

import { authClient } from "@/features/auth/shared/core/authClient.ts";
import { buildLogInUrl } from "@/features/auth/shared/core/authRoutes.ts";
import {
  registerPasskey,
  type PasskeyRegisterResult,
} from "@/features/auth/shared/passkeys/passkeyClientHelpers.ts";

function isSessionNotFresh(result: PasskeyRegisterResult): boolean {
  return (
    result.status === "error" &&
    typeof result.error === "object" &&
    result.error !== null &&
    "code" in result.error &&
    String((result.error as { code?: unknown }).code) === "SESSION_NOT_FRESH"
  );
}

export interface RegisterPasskeyOptions {
  password?: string | undefined;
  /** Asked when the session is stale; resolve null to cancel silently. */
  promptPassword?: (() => Promise<string | null>) | undefined;
}

export function usePasskeyRegister() {
  const [isRegistering, setIsRegistering] = useState(false);
  const busyRef = useRef(false);

  const register = useCallback(
    async (
      name: string,
      opts?: RegisterPasskeyOptions,
    ): Promise<PasskeyRegisterResult> => {
      if (busyRef.current) return { status: "busy" };
      busyRef.current = true;
      setIsRegistering(true);
      try {
        let result = await registerPasskey(name, opts?.password);
        let attemptedPassword = Boolean(opts?.password);

        // Stale session: sudo step-up in place, no sign-out round trip.
        if (
          isSessionNotFresh(result) &&
          !attemptedPassword &&
          opts?.promptPassword
        ) {
          const password = await opts.promptPassword();
          if (!password) return { status: "cancelled" };
          attemptedPassword = true;
          result = await registerPasskey(name, password);
        }

        // Sign out first, else /log-in bounces back to returnTo.
        if (isSessionNotFresh(result) && !attemptedPassword) {
          try {
            await authClient.signOut();
          } catch {
            // Still navigate: worst case the login bounce repeats once.
          }
          window.location.assign(
            buildLogInUrl({
              returnTo: `${window.location.pathname}${window.location.search}`,
            }),
          );
        }
        return result;
      } finally {
        busyRef.current = false;
        setIsRegistering(false);
      }
    },
    [],
  );

  return { register, isRegistering };
}
