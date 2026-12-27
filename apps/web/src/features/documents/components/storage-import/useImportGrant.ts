"use client";

import { useMemo } from "react";

import { parseOrgMetadata } from "@/features/organization";
import { parseImportGrant } from "@/lib/storage/import/grant";

export function useImportGrant(
  organizationMetadata: string | null | undefined,
) {
  return useMemo(
    () => parseImportGrant(parseOrgMetadata(organizationMetadata)),
    [organizationMetadata],
  );
}
