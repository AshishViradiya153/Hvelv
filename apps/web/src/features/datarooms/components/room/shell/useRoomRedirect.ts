"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { roomsUrlBySlug } from "@/lib/utils/routes/dataroomRoutes";

export function useRoomRedirect({
  dataroom,
  dataroomIsPending,
  dataroomError,
  organizationSlug,
}: {
  dataroom: unknown;
  dataroomIsPending: boolean;
  dataroomError: unknown;
  organizationSlug: string;
}) {
  const { t } = useLingui();
  const router = useRouter();

  useEffect(() => {
    if (dataroomIsPending || dataroom) return;
    const responseStatus = (
      dataroomError as { status?: number | undefined } | undefined
    )?.status;
    if (responseStatus === 404) {
      toast.error(t`You don't have access to this dataroom!`);
      router.replace(roomsUrlBySlug(organizationSlug));
    }
  }, [dataroom, dataroomIsPending, dataroomError, organizationSlug, router, t]);
}
