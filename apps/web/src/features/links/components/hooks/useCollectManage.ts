"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  hasManagePerm,
  manageUpdateMode,
  normalizeManagePerms,
  permissionsFromFlags,
  type ManagePerm,
  type UpdateMode,
} from "@/features/sharing";

type ManageModeChoice = UpdateMode | "none";

export function useCollectManage() {
  const [updateMode, setUpdateMode] = useState<ManageModeChoice>("none");
  const [deleteEnabled, setDeleteEnabled] = useState(false);

  const perms = useMemo(
    () =>
      permissionsFromFlags({
        replace: updateMode === "replace",
        version: updateMode === "version",
        delete: deleteEnabled,
      }),
    [updateMode, deleteEnabled],
  );

  // Kept in sync for getPerms(); hydrate/reset also write eagerly.
  const permsRef = useRef<ManagePerm[]>(perms);
  useEffect(() => {
    permsRef.current = perms;
  }, [perms]);

  const reset = useCallback(() => {
    setUpdateMode("none");
    setDeleteEnabled(false);
    permsRef.current = [];
  }, []);

  const hydrate = useCallback((raw: readonly string[] | null | undefined) => {
    const next = normalizeManagePerms(raw);
    setUpdateMode(manageUpdateMode(next) ?? "none");
    setDeleteEnabled(hasManagePerm(next, "delete"));
    permsRef.current = next;
  }, []);

  const getPerms = useCallback(() => permsRef.current, []);

  return useMemo(
    () => ({
      updateMode,
      setUpdateMode,
      deleteEnabled,
      setDeleteEnabled,
      perms,
      getPerms,
      reset,
      hydrate,
    }),
    [updateMode, deleteEnabled, perms, getPerms, reset, hydrate],
  );
}
