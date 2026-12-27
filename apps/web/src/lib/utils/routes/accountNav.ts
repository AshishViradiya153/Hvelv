import type { ComponentType } from "react";
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";

import {
  Fingerprint,
  Shield,
  User,
  type LucideIcon,
} from "@hvelv/ui/components/icons";
import { ExperienceIcon } from "@hvelv/ui/components/icons/ExperienceIcon";

import {
  accountRoutes,
  type AccountPage,
} from "@/lib/utils/routes/accountRoutes";

type NavIcon = LucideIcon | ComponentType<{ className?: string | undefined }>;

export type AccountNavTab = {
  page: AccountPage;
  icon: NavIcon;
  href: string;
};

type AccountNavLabels = Record<AccountPage, string>;

const ACCOUNT_PAGE_LABELS = {
  profile: msg`Profile`,
  experience: msg`Experience`,
  security: msg`Security`,
  passkeys: msg`Passkeys`,
} satisfies Record<AccountPage, MessageDescriptor>;

const ACCOUNT_NAV_TABS: AccountNavTab[] = [
  { page: "profile", icon: User, href: accountRoutes.profile },
  { page: "experience", icon: ExperienceIcon, href: accountRoutes.experience },
  { page: "security", icon: Shield, href: accountRoutes.security },
  { page: "passkeys", icon: Fingerprint, href: accountRoutes.passkeys },
];

export function accountNavTabs(): AccountNavTab[] {
  return ACCOUNT_NAV_TABS;
}

export function accountPageLabels(
  translate: (descriptor: MessageDescriptor) => string,
): AccountNavLabels {
  return {
    profile: translate(ACCOUNT_PAGE_LABELS.profile),
    experience: translate(ACCOUNT_PAGE_LABELS.experience),
    security: translate(ACCOUNT_PAGE_LABELS.security),
    passkeys: translate(ACCOUNT_PAGE_LABELS.passkeys),
  };
}

export function isAccountPageActive(
  pathname: string,
  page: AccountPage,
): boolean {
  return pathname.startsWith(accountRoutes[page]);
}
