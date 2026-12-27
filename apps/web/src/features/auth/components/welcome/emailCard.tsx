"use client";

import { useCallback } from "react";
import { toast } from "sonner";

import type { AppLocale } from "@hvelv/shared/lib/i18n/appLocales";

import { PublicLocaleSwitcher } from "@/components/common/PublicLocaleSwitcher";
import { useSessionContext } from "@/features/auth/hooks/useSessionContext";
import { UserAvatarMenu } from "@/features/organization";
import { updateUserPrefs } from "@/lib/actions/userPrefs";

export default function EmailCard() {
  const { user, isLoading } = useSessionContext();
  const showUser = Boolean(user) && !isLoading;

  const persistLanguage = useCallback(
    async (locale: AppLocale) => {
      if (!user || isLoading) return;
      const res = await updateUserPrefs({ language: locale });
      if (!res.success) {
        toast.error(res.error);
      }
    },
    [user, isLoading],
  );

  return (
    <div className="absolute top-0 z-10 flex h-12 w-full items-center justify-end gap-2 px-4 sm:px-6 lg:px-8 xl:px-10 2xl:px-12">
      <PublicLocaleSwitcher onLocaleChange={persistLanguage} />
      {showUser && user ? (
        <UserAvatarMenu
          user={user}
          showAccountLinks={false}
          preferences={null}
        />
      ) : null}
    </div>
  );
}
