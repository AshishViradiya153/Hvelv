"use client";

import { useMemo, useRef, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { useAdvancedGate } from "@/features/billing";
import type { DuplicateInclude } from "@/features/datarooms/server/rooms/duplicateRoomMain";
import { normalizeDuplicateInclude } from "@/features/datarooms/shared/duplicateInclude";
import { duplicateDataroom } from "@/lib/actions/duplicateRoom";
import { invalidateOrgRooms } from "@/lib/query/invalidation";
import { createActionKey } from "@/lib/query/mutations";

export type DuplicateRoomProps = {
  sourceDataRoomId: string;
  sourceName: string;
  organizationSlug: string;
  organizationId: string;
  sourceEnableQA?: boolean | undefined;
  onOpenChange: (open: boolean) => void;
  onSuccess?:
    ((data: { id: string; name: string }) => Promise<void> | void) | undefined;
};

export type IncludeKey = keyof DuplicateInclude;
export type IncludeMode = "recommended" | "all" | "custom";

export type IncludeOption = {
  key: IncludeKey;
  label: string;
  hint?: string | undefined;
  locked?: boolean | undefined;
  guard?: ((fn: () => void) => void) | undefined;
  disabled?: boolean | undefined;
};

const ALL_KEYS: IncludeKey[] = [
  "structure",
  "documents",
  "settings",
  "groups",
  "links",
  "qaEnabled",
  "tasks",
];

export function useDuplicateDataroomDialog({
  sourceDataRoomId,
  sourceName,
  organizationSlug,
  organizationId,
  sourceEnableQA = false,
  onOpenChange,
  onSuccess,
}: DuplicateRoomProps) {
  const { t } = useLingui();
  const alive = useRef(true);
  const createKeyRef = useRef<string | null>(null);
  const submittingRef = useRef(false);
  const createSignatureRef = useRef<string | null>(null);
  const gate = useAdvancedGate(organizationSlug);

  const groupsLock = gate.feature("dataroomGroups");
  const qaLock = gate.feature("qa");
  const tasksLock = gate.feature("tasks");

  const planInclude = useMemo(
    () => ({
      groups: !groupsLock.locked,
      qaEnabled: !qaLock.locked,
      tasks: !tasksLock.locked,
    }),
    [groupsLock.locked, qaLock.locked, tasksLock.locked],
  );

  const recommendedInclude = useMemo(
    (): DuplicateInclude => ({
      structure: true,
      documents: true,
      settings: true,
      groups: planInclude.groups,
      links: false,
      qaEnabled: sourceEnableQA && planInclude.qaEnabled,
      tasks: false,
    }),
    [planInclude, sourceEnableQA],
  );

  const allInclude = useMemo(
    (): DuplicateInclude => ({
      structure: true,
      documents: true,
      settings: true,
      groups: planInclude.groups,
      links: true,
      qaEnabled: planInclude.qaEnabled,
      tasks: planInclude.tasks,
    }),
    [planInclude],
  );

  const [name, setName] = useState(() => t`Copy of ${sourceName}`);
  const [include, setInclude] = useState<DuplicateInclude>(recommendedInclude);
  const [includeMode, setIncludeMode] = useState<IncludeMode>("recommended");
  const [busy, setBusy] = useState(false);
  const [defaultsApplied, setDefaultsApplied] = useState(false);

  if (gate.dataReady && !defaultsApplied) {
    setDefaultsApplied(true);
    setInclude(recommendedInclude);
    setIncludeMode("recommended");
  }

  const modeLabels = useMemo(
    (): Record<IncludeMode, string> => ({
      recommended: t`Recommended`,
      all: t`All`,
      custom: t`Custom`,
    }),
    [t],
  );

  function applyIncludeMode(mode: IncludeMode) {
    setIncludeMode(mode);
    if (mode === "recommended") setInclude(recommendedInclude);
    else if (mode === "all") setInclude(allInclude);
  }

  function setIncludeKey(key: IncludeKey, next: boolean) {
    setIncludeMode("custom");
    setInclude((prev) => {
      const updated = { ...prev, [key]: next };

      if (key === "links" && next) {
        updated.structure = true;
        updated.documents = true;
        if (!groupsLock.locked) updated.groups = true;
      }

      if (key === "documents" && next) updated.structure = true;

      if (key === "structure" && !next) {
        updated.documents = false;
        updated.links = false;
      }
      if (key === "documents" && !next) updated.links = false;
      if (key === "groups" && !next) updated.links = false;

      return normalizeDuplicateInclude(updated, {
        canGroups: !groupsLock.locked,
        canQa: !qaLock.locked,
        canTasks: !tasksLock.locked,
      });
    });
  }

  function toggleWithGate(
    key: IncludeKey,
    locked: boolean,
    guard: (fn: () => void) => void,
    next: boolean,
  ) {
    if (locked && next) {
      guard(() => setIncludeKey(key, true));
      return;
    }
    setIncludeKey(key, next);
  }

  function handleOpenChange(next: boolean) {
    if (!next && (busy || submittingRef.current)) return;
    if (!next) alive.current = false;
    onOpenChange(next);
  }

  const canSubmit =
    name.trim().length > 0 &&
    !busy &&
    gate.dataReady &&
    ALL_KEYS.some((k) => include[k]);

  function handleDuplicate() {
    if (!canSubmit || submittingRef.current) return;

    submittingRef.current = true;
    alive.current = true;
    setBusy(true);
    const signature = JSON.stringify([
      sourceDataRoomId,
      name.trim(),
      include,
      organizationId,
    ]);
    if (createSignatureRef.current !== signature) {
      createSignatureRef.current = signature;
      createKeyRef.current = createActionKey();
    }
    const promise = duplicateDataroom({
      sourceDataRoomId,
      name: name.trim(),
      include: normalizeDuplicateInclude(include, {
        canGroups: !groupsLock.locked,
        canQa: !qaLock.locked,
        canTasks: !tasksLock.locked,
      }),
      organizationId,
      idempotencyKey: createKeyRef.current ?? undefined,
    }).then(async (result) => {
      if (!result.success) {
        throw new Error(result.error || t`Failed to duplicate dataroom`);
      }
      if (!alive.current) return result.data;
      await invalidateOrgRooms(organizationSlug);
      try {
        await onSuccess?.(result.data);
      } catch (error) {
        console.error("Duplicated room but success callback failed:", error);
      }
      onOpenChange(false);
      createKeyRef.current = null;
      createSignatureRef.current = null;
      return result.data;
    });

    void toast.promise(promise, {
      loading: t`Duplicating dataroom…`,
      success: (data) => {
        const roomName = data.name;
        return t`Created “${roomName}”`;
      },
      error: (e) =>
        e instanceof Error ? e.message : t`Failed to duplicate dataroom`,
    });

    void promise.finally(() => {
      submittingRef.current = false;
      if (alive.current) setBusy(false);
    });
  }

  const linksRequiresDeps = include.links;
  const includeOptions: IncludeOption[] = [
    {
      key: "structure",
      label: t`Folder structure`,
      disabled: linksRequiresDeps,
      hint: linksRequiresDeps ? t`Required by links` : undefined,
    },
    {
      key: "documents",
      label: t`Documents`,
      disabled: !include.structure || linksRequiresDeps,
      hint: linksRequiresDeps
        ? t`Required by links`
        : !include.structure
          ? t`Requires folder structure`
          : t`Same files shared into the new room`,
    },
    {
      key: "settings",
      label: t`Room settings`,
      hint: t`Description, view mode, tags, upload rules`,
    },
    {
      key: "groups",
      label: t`Viewer groups & permissions`,
      locked: groupsLock.locked,
      guard: groupsLock.guard,
      disabled: linksRequiresDeps && !groupsLock.locked,
      hint:
        linksRequiresDeps && !groupsLock.locked
          ? t`Required by links`
          : t`Includes group members and access rules`,
    },
    {
      key: "links",
      label: t`Links`,
      hint: t`Active links only · needs structure, documents & groups · new URLs`,
    },
    {
      key: "qaEnabled",
      label: t`Q&A`,
      locked: qaLock.locked,
      guard: qaLock.guard,
      hint: t`Turns Q&A on and copies published FAQ - drafts are not copied`,
    },
    {
      key: "tasks",
      label: t`Tasks boards`,
      locked: tasksLock.locked,
      guard: tasksLock.guard,
      hint: t`Sections and items - not comments`,
    },
  ];

  return {
    name,
    setName,
    include,
    includeMode,
    busy,
    modeLabels,
    includeOptions,
    canSubmit,
    handleDuplicate,
    handleOpenChange,
    applyIncludeMode,
    handleToggleInclude: (option: IncludeOption, next: boolean) => {
      if (option.locked != null && option.guard) {
        toggleWithGate(option.key, option.locked, option.guard, next);
        return;
      }
      setIncludeKey(option.key, next);
    },
    limitDialog: gate.LimitDialog,
  };
}
