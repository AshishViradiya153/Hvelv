"use client";

import { Logo } from "@hvelv/ui/components/logo";

import { HeaderShell } from "@/components/layouts/HeaderShell";
import { useSessionContext } from "@/features/auth/hooks/useSessionContext";
import { UserAvatarMenu } from "@/features/organization/components/UserAvatarMenu";

import { UserPreferencesMenuItems } from "./UserPreferencesMenuItems";

export function AppShellHeader() {
  const { user } = useSessionContext();

  if (!user) {
    return null;
  }

  return (
    <HeaderShell>
      <Logo href="/organizations" />

      <div className="flex items-center">
        <UserAvatarMenu
          user={user}
          preferences={<UserPreferencesMenuItems />}
        />
      </div>
    </HeaderShell>
  );
}
