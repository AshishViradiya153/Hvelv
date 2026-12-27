"use client";

import { useMemo, type ReactNode } from "react";
import Link from "next/link";
import { Trans, useLingui } from "@lingui/react/macro";
import { useTheme } from "next-themes";

import { HVELV_BOOKING_URL, PUBLIC_CONTACT_URL } from "@hvelv/shared/lib/brand";
import { initials } from "@hvelv/shared/lib/initials";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@hvelv/ui/components/avatar";
import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@hvelv/ui/components/dropdownMenu";
import {
  CalendarClock,
  Fingerprint,
  Github,
  LogOut,
  Mail,
  Monitor,
  Moon,
  Shield,
  Sun,
  User,
} from "@hvelv/ui/components/icons";
import { ExperienceIcon } from "@hvelv/ui/components/icons/ExperienceIcon";
import { ToggleGroup, ToggleGroupItem } from "@hvelv/ui/components/toggleGroup";

import { useSessionContext } from "@/features/auth/hooks/useSessionContext";
import { LOG_IN_PATH } from "@/features/auth/shared/core/authRoutes";
import { useRouteConfig } from "@/hooks/layout/useRouteConfig";
import { getImageUrl } from "@/lib/storage/imageUrl";
import { persistUiPreferences } from "@/lib/user-preferences/persistUiPreferences";
import { accountRoutes } from "@/lib/utils/routes/accountRoutes";

function getUserInitials(
  name: string | null | undefined,
  email: string | undefined,
): string {
  return initials(name, email, "U");
}

const HVELV_GITHUB_URL = "https://github.com/ridhamHvelv/hvelv";

const externalLinks = [
  {
    href: HVELV_GITHUB_URL,
    Icon: Github,
    label: <Trans>Hvelv on GitHub</Trans>,
  },
  {
    href: PUBLIC_CONTACT_URL,
    Icon: Mail,
    label: <Trans>Contact Us</Trans>,
  },
  {
    href: HVELV_BOOKING_URL,
    Icon: CalendarClock,
    label: <Trans>Book a call</Trans>,
  },
] as const;

interface UserMenuContentProps {
  user: {
    id: string;
    name: string | null;
    email: string;
    image?: string | null | undefined;
  };
  showAccountLinks?: boolean | undefined;
  /** Preference controls need route-scoped providers; public routes pass null. */
  preferences: ReactNode;
}

export function UserMenuContent({
  user,
  showAccountLinks = true,
  preferences,
}: UserMenuContentProps) {
  const { t } = useLingui();
  const { signOut } = useSessionContext();
  const { theme, setTheme } = useTheme();
  const { isAccount, sidebarType } = useRouteConfig();
  const shouldShowAccountLinks =
    showAccountLinks && !isAccount && sidebarType !== "organization";

  const userInitials = getUserInitials(user.name, user.email);

  const handleLogOut = async () => {
    await signOut();
    window.location.assign(LOG_IN_PATH);
  };

  const themeOptions = useMemo(
    () =>
      [
        { value: "light", icon: Sun, label: t`Light theme` },
        { value: "dark", icon: Moon, label: t`Dark theme` },
        { value: "system", icon: Monitor, label: t`System theme` },
      ] as const,
    [t],
  );

  const currentTheme = theme ?? "system";

  return (
    <>
      <DropdownMenuLabel className="p-0 font-normal">
        <div className="flex items-center gap-2 px-1 py-1.5">
          <Avatar className="h-8 w-8 rounded-lg">
            {user.image && (
              <AvatarImage
                src={getImageUrl(user.image) || undefined}
                alt={user.name || user.email}
              />
            )}
            <AvatarFallback className="rounded-lg">
              {userInitials}
            </AvatarFallback>
          </Avatar>
          <div className="grid flex-1 text-left text-sm leading-tight">
            <span className="truncate font-medium">
              {user.name || user.email.split("@")[0]}
            </span>
            <span className="text-muted-foreground truncate text-xs">
              {user.email}
            </span>
          </div>
        </div>
      </DropdownMenuLabel>
      <DropdownMenuSeparator />
      {shouldShowAccountLinks ? (
        <>
          <DropdownMenuGroup>
            <DropdownMenuItem asChild className="py-1.5">
              <Link href={accountRoutes.profile} className="cursor-pointer">
                <User className="h-4 w-4" />
                <span className="text-xs">
                  <Trans>Profile</Trans>
                </span>
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild className="py-1.5">
              <Link href={accountRoutes.experience} className="cursor-pointer">
                <ExperienceIcon className="h-4 w-4" />
                <span className="text-xs">
                  <Trans>Experience</Trans>
                </span>
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild className="py-1.5">
              <Link href={accountRoutes.security} className="cursor-pointer">
                <Shield className="h-4 w-4" />
                <span className="text-xs">
                  <Trans>Security</Trans>
                </span>
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild className="py-1.5">
              <Link href={accountRoutes.passkeys} className="cursor-pointer">
                <Fingerprint className="h-4 w-4" />
                <span className="text-xs">
                  <Trans>Passkeys</Trans>
                </span>
              </Link>
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
        </>
      ) : null}
      <div className="flex items-center justify-between gap-2 px-2 py-1.5">
        <span className="text-foreground text-xs font-medium">
          <Trans>Theme</Trans>
        </span>
        <ToggleGroup
          type="single"
          value={currentTheme}
          onValueChange={(value) => {
            if (value) {
              setTheme(value);
              persistUiPreferences({
                theme: value as "light" | "dark" | "system",
              });
            }
          }}
          className="rounded-full"
          variant="outline"
          size="sm"
        >
          {themeOptions.map((option) => {
            const Icon = option.icon;
            return (
              <ToggleGroupItem
                key={option.value}
                value={option.value}
                aria-label={option.label}
                className="px-2!"
              >
                <Icon className="h-4 w-4" />
              </ToggleGroupItem>
            );
          })}
        </ToggleGroup>
      </div>

      {preferences}

      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        {externalLinks.map(({ href, Icon, label }) => (
          <DropdownMenuItem key={href} asChild className="py-1.5">
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="cursor-pointer"
            >
              <Icon className="h-4 w-4" />
              <span className="text-xs">{label}</span>
            </a>
          </DropdownMenuItem>
        ))}
        <DropdownMenuItem
          variant="destructive"
          onClick={handleLogOut}
          className="cursor-pointer py-1.5"
        >
          <LogOut className="h-4 w-4" />
          <span className="text-xs">
            <Trans>Log Out</Trans>
          </span>
        </DropdownMenuItem>
      </DropdownMenuGroup>
    </>
  );
}
