"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { redirect } from "next/navigation";

import { stripVerifySearchParams } from "@/features/auth/shared/flows/verifyLinkSession.client.ts";
import { parseResetParams } from "@/features/auth/shared/password/passwordResetToken.ts";
import {
  clearResetFlowStage,
  formatResetCooldown,
  getResetCooldownSnapshot,
  readResetFlowStage,
  recordResetSent,
  setResetFlowStage,
  subscribeResetCooldown,
} from "@/features/auth/shared/password/passwordResetUi.ts";
import {
  captureResetSession,
  clearResetTokenSession,
  getResetSessionMeta,
  type ResetSessionMeta,
} from "@/lib/actions/passwordReset";

const subscribeNever = () => () => {};

export function useResetCooldown(email: string | null | undefined) {
  const normalizedEmail = email?.trim().toLowerCase() ?? null;

  const getSnapshot = useCallback(
    () => getResetCooldownSnapshot(normalizedEmail),
    [normalizedEmail],
  );

  const remainingMs = useSyncExternalStore(
    subscribeResetCooldown,
    getSnapshot,
    () => 0,
  );

  const recordSent = useCallback(
    (email?: string) => {
      const target = email?.trim() ? email : normalizedEmail;
      if (!target) return;
      recordResetSent(target);
    },
    [normalizedEmail],
  );

  const canSend = remainingMs <= 0;
  const cooldownLabel = formatResetCooldown(remainingMs);

  return { canSend, cooldownLabel, recordSent };
}

export function useResetSession(
  query: string,
  page: "verify" | "reset",
): ResetSessionMeta | null {
  const [meta, setMeta] = useState<ResetSessionMeta | null>(null);

  useEffect(() => {
    let cancelled = false;
    const wasCancelled = (): boolean => cancelled;

    void (async () => {
      try {
        const fromUrl = parseResetParams(new URLSearchParams(query));
        if (fromUrl) {
          const result = await captureResetSession({
            token: fromUrl.token,
            afterPasswordReset: fromUrl.afterPasswordReset,
          });
          if (wasCancelled()) return;

          if (result.success) {
            setMeta(result.data);
            setResetFlowStage(page);
            stripVerifySearchParams();
            return;
          }
          clearResetFlowStage();
          await clearResetTokenSession();
          if (wasCancelled()) return;
          setMeta({ hasToken: false });
          stripVerifySearchParams();
          return;
        }

        const cookieMeta = await getResetSessionMeta();
        if (wasCancelled()) return;
        setMeta(cookieMeta.hasToken ? cookieMeta : { hasToken: false });
        if (cookieMeta.hasToken) {
          stripVerifySearchParams();
        }
      } catch {
        // Without a terminal value the panel would stay in its loading state.
        if (!wasCancelled()) setMeta({ hasToken: false });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [query, page]);

  return meta;
}

export async function discardResetSession(): Promise<void> {
  clearResetFlowStage();
  await clearResetTokenSession();
}

export function useResetFlowGuard(options: {
  page: "verify" | "reset";
  logInHref: string;
  resetPasswordHref: string | null;
}) {
  const clientReady = useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );

  if (!clientReady) return;

  const stage = readResetFlowStage();
  if (stage === "done") {
    redirect(options.logInHref);
  }
  if (
    options.page === "verify" &&
    stage === "reset" &&
    options.resetPasswordHref
  ) {
    redirect(options.resetPasswordHref);
  }
}
