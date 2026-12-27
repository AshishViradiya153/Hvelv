"use client";

import { useCallback } from "react";
import { useLingui } from "@lingui/react/macro";

export type RoleDisplay = {
  label: string;
  variant: "default" | "secondary" | "outline";
};

export function useRoleDisplay() {
  const { t } = useLingui();

  return useCallback(
    (role: string | string[]): RoleDisplay => {
      switch (role) {
        case "owner":
          return { label: t`Owner`, variant: "default" };
        case "admin":
          return { label: t`Admin`, variant: "secondary" };
        case "member":
          return { label: t`Member`, variant: "outline" };
        default:
          return { label: String(role), variant: "outline" };
      }
    },
    [t],
  );
}
