"use client";

import { useMemo } from "react";
import { useQueryState } from "nuqs";

import { isUuid } from "@/lib/utils/isUuid";

import { tagIdsParser } from "./tableNuqs.ts";

export function useActiveTagId(): string | undefined {
  const [tagIdsParam] = useQueryState("tagId", tagIdsParser);
  return useMemo(
    () =>
      (tagIdsParam ?? [])
        .map((raw) => (typeof raw === "string" ? raw.trim() : ""))
        .find(isUuid),
    [tagIdsParam],
  );
}
