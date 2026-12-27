"use client";

import type { ReactNode } from "react";
import Image from "next/image";
import { useLingui } from "@lingui/react/macro";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@hvelv/ui/components/dropdownMenu";
import { UserIcon } from "@hvelv/ui/components/icons/UserIcon";

import { UserMenuContent } from "@/components/layouts/DefaultLayout/components/UserMenuContent";
import { getImageUrl } from "@/lib/storage/imageUrl";

type UserAvatarMenuUser = {
  id: string;
  name: string | null;
  email: string;
  image?: string | null | undefined;
};

interface UserAvatarMenuProps {
  user: UserAvatarMenuUser;
  size?: number | undefined;
  showAccountLinks?: boolean | undefined;
  /** Preference controls require route-scoped providers; public routes pass null. */
  preferences: ReactNode;
}

export function UserAvatarMenu({
  user,
  size = 32,
  showAccountLinks = true,
  preferences,
}: UserAvatarMenuProps) {
  const { t } = useLingui();
  const label = t`User menu`;
  const imageUrl = user.image ? getImageUrl(user.image) : null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="focus-visible:ring-sidebar-accent/60 hover:bg-muted flex items-center rounded-full p-1 transition-colors focus-visible:ring-1 focus-visible:outline-none"
          aria-label={label}
        >
          {imageUrl ? (
            <Image
              src={imageUrl}
              alt={user.name || user.email}
              width={size}
              height={size}
              className="rounded-full object-cover"
            />
          ) : (
            <UserIcon size={size} />
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        className="w-72"
        align="end"
        aria-label={label}
        sideOffset={4}
      >
        <UserMenuContent
          user={user}
          showAccountLinks={showAccountLinks}
          preferences={preferences}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
