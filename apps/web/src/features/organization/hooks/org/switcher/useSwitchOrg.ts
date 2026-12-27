"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { refreshSession } from "@/features/auth";

import { activateOrg } from "./activateOrg";

export function useSwitchOrg() {
  const { t } = useLingui();
  const router = useRouter();
  const [pending, setPending] = useState(false);

  const switchOrg = useCallback(
    async (organizationId: string, slug: string, redirect = true) => {
      setPending(true);
      try {
        const activated = await activateOrg(
          organizationId,
          t`Failed to switch organization`,
        );
        if (!activated) {
          return { success: false };
        }
        await refreshSession().catch(() => {});
        if (redirect) {
          router.push(`/organization/${slug}`);
        }
        return { success: true };
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : t`Failed to switch organization`;
        toast.error(msg);
        return { success: false };
      } finally {
        setPending(false);
      }
    },
    [router, t],
  );

  return { switchOrg, pending };
}
