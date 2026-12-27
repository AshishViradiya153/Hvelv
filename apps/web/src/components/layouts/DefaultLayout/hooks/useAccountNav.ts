"use client";

import { useMemo } from "react";
import { usePathname } from "next/navigation";
import { useLingui } from "@lingui/react/macro";

import {
  accountNavTabs,
  accountPageLabels,
  isAccountPageActive,
} from "@/lib/utils/routes/accountNav";
import { accountRoutes } from "@/lib/utils/routes/accountRoutes";

export function useAccountNav() {
  const { t, i18n } = useLingui();
  const pathname = usePathname();

  return useMemo(() => {
    const labels = accountPageLabels((descriptor) => i18n._(descriptor));
    const tabs = accountNavTabs().map((tab) => ({
      ...tab,
      label: labels[tab.page],
      isActive: isAccountPageActive(pathname, tab.page),
      tooltip: labels[tab.page],
    }));

    return {
      back: {
        href: accountRoutes.back,
        label: t`Back`,
      },
      tabs,
    };
  }, [i18n, pathname, t]);
}
