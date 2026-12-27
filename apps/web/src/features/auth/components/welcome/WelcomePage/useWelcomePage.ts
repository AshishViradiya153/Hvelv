"use client";

import { useCreateOrg, useOrgForm } from "@/features/organization";

import { useWelcomeLayout } from "../LayoutClient";

export function useWelcomePage() {
  const { create, isPending } = useCreateOrg();
  const { setSelectedRegion } = useWelcomeLayout();
  const orgForm = useOrgForm({
    create,
    onRegionChange: setSelectedRegion,
  });

  return { ...orgForm, isPending, setSelectedRegion };
}

export type WelcomePageReturn = ReturnType<typeof useWelcomePage>;
