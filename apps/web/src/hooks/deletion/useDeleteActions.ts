"use client";

import { useCallback } from "react";

import {
  authClient,
  refreshSession,
} from "@/features/auth/shared/core/authClient";
import { deleteOrg } from "@/lib/actions/org";
import { deleteUser } from "@/lib/actions/user";
import { readActionError } from "@/lib/api/clientErrors";
import { clearClientCaches } from "@/lib/query/client";

async function afterAccountDelete(): Promise<void> {
  try {
    await clearClientCaches();
  } catch {
    /* non-fatal */
  }
  try {
    await authClient.signOut();
  } catch {
    /* still redirect */
  }
  window.location.assign("/log-in");
}

export function useDeleteAccount() {
  return useCallback(async () => {
    const result = await deleteUser({});

    if (result.success) {
      await afterAccountDelete();
    }

    const err = readActionError(result);
    return {
      success: result.success,
      error: err?.message,
      code: err?.code,
    };
  }, []);
}

export function useDeleteOrg(organizationId: string) {
  return useCallback(async () => {
    const result = await deleteOrg({ organizationId });

    if (result.success) {
      try {
        await refreshSession();
      } catch {
        /* still leave the deleted org */
      }
      window.location.assign("/organizations");
    }

    const err = readActionError(result);
    return {
      success: result.success,
      error: err?.message,
      code: err?.code,
    };
  }, [organizationId]);
}
