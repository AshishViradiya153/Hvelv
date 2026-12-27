"use client";

import { useActiveOrganization } from "@/features/organization/hooks/org/switcher/useActiveOrganization";

export interface SidebarState {
  activeOrganization: {
    id: string;
    name: string;
    slug: string;
  } | null;
  isLoading: boolean;
}

export function useSidebarData(): SidebarState {
  const { activeOrganization, isPending } = useActiveOrganization();

  return {
    activeOrganization: activeOrganization
      ? {
          id: activeOrganization.id,
          name: activeOrganization.name,
          slug: activeOrganization.slug,
        }
      : null,
    isLoading: Boolean(isPending),
  };
}
