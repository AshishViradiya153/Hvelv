"use client";

import { useOrgForm } from "@/features/organization/hooks/org/form/useOrgForm";
import type { useCreateOrg } from "@/features/organization/hooks/org/switcher/useCreateOrg";

export type CreateOrgForm = ReturnType<typeof useCreateOrgForm>;

export function useCreateOrgForm({
  create,
  onClose,
}: {
  create: ReturnType<typeof useCreateOrg>["create"];
  onClose: () => void;
}) {
  const orgForm = useOrgForm({ create, onCreated: onClose });

  return { ...orgForm, handleCancel: onClose };
}
