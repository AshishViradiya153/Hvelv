import type { Passkey } from "@better-auth/passkey/client";

import { authClient } from "@/features/auth/shared/core/authClient.ts";
import type { AuthFetchOutcome } from "@/features/auth/shared/passkeys/passkeyClientHelpers.ts";

export type PasskeyRecord = Passkey & {
  lastUsedAt?: Date | string | null | undefined;
};

export function passkeyClient() {
  return {
    listUserPasskeys: async (): Promise<AuthFetchOutcome<Passkey[]>> => {
      const outcome = await authClient.$fetch<Passkey[]>(
        "/passkey/list-user-passkeys",
        {
          method: "GET",
          throw: false,
        },
      );
      return {
        data: outcome.data ?? null,
        error: outcome.error ?? null,
      };
    },
    deletePasskey: async (args: {
      id: string;
      // Sudo step-up for stale sessions; gate reads it pre-handler.
      password?: string | undefined;
    }): Promise<AuthFetchOutcome<unknown>> => {
      const outcome = await authClient.$fetch<unknown>(
        "/passkey/delete-passkey",
        {
          method: "POST",
          body: args,
          throw: false,
        },
      );
      return {
        data: outcome.data ?? null,
        error: outcome.error ?? null,
      };
    },
    updatePasskey: async (args: {
      id: string;
      name: string;
    }): Promise<AuthFetchOutcome<unknown>> => {
      const outcome = await authClient.$fetch<unknown>(
        "/passkey/update-passkey",
        {
          method: "POST",
          body: args,
          throw: false,
        },
      );
      return {
        data: outcome.data ?? null,
        error: outcome.error ?? null,
      };
    },
  };
}

export async function fetchPasskeys(
  loadErrorMessage: string,
): Promise<PasskeyRecord[]> {
  const { data, error } = await passkeyClient().listUserPasskeys();
  if (error) {
    throw new Error(
      error instanceof Error && error.message
        ? error.message
        : loadErrorMessage,
    );
  }
  return data ?? [];
}
