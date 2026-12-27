"use client";

import { useCallback, useMemo } from "react";
import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { Trash2 } from "@hvelv/ui/components/icons";
import { Kbd, KbdGroup } from "@hvelv/ui/components/kbd";
import { useKeyboardShortcut } from "@hvelv/ui/hooks/useKeyboardShortcut";
import { cn } from "@hvelv/ui/lib/utils";

import { PowerIcon, upgradePlanMsg, useAdvancedGate } from "@/features/billing";
import { useIsApplePlatform } from "@/lib/utils/platform";

const MAC_OPEN_KEYS = ["meta+backspace", "meta+delete"];
const WIN_OPEN_KEYS = ["delete"];
const EXIT_KEY = "escape";

export type TrashFooterProps = {
  organizationSlug: string;
  collapsed: boolean;
  inTrash: boolean;
  onToggle: () => void;
  inSheet?: boolean | undefined;
  bypassGate?: boolean | undefined;
};

export function TrashFooter({
  organizationSlug,
  collapsed,
  inTrash,
  onToggle,
  inSheet = false,
  bypassGate = false,
}: TrashFooterProps) {
  const { t } = useLingui();
  const isApple = useIsApplePlatform();
  const gate = useAdvancedGate(organizationSlug, "trashRecovery");
  const locked = !bypassGate && gate.locked && !inTrash;

  const openKeys = isApple ? MAC_OPEN_KEYS : WIN_OPEN_KEYS;

  const openKbd = useMemo(
    () =>
      isApple ? (
        <KbdGroup>
          <Kbd>⌘⌫</Kbd>
        </KbdGroup>
      ) : (
        <KbdGroup>
          <Kbd>Del</Kbd>
        </KbdGroup>
      ),
    [isApple],
  );

  const exitKbd = useMemo(
    () => (
      <KbdGroup>
        <Kbd>
          <Trans>Esc</Trans>
        </Kbd>
      </KbdGroup>
    ),
    [],
  );

  const toggle = useCallback(() => {
    if (inTrash) {
      onToggle();
      return;
    }
    if (!bypassGate && gate.locked) {
      gate.guard(onToggle);
      return;
    }
    onToggle();
  }, [inTrash, onToggle, gate, bypassGate]);

  const open = useCallback(() => {
    if (!inTrash) toggle();
  }, [toggle, inTrash]);

  const exit = useCallback(() => {
    if (inTrash) onToggle();
  }, [inTrash, onToggle]);

  useKeyboardShortcut(openKeys, open, {
    priority: 5,
    enabled: !inTrash,
    sheet: inSheet,
  });

  useKeyboardShortcut(EXIT_KEY, exit, {
    priority: 5,
    enabled: inTrash,
    sheet: inSheet,
  });

  const label = t`Trash`;
  const trashPlan = t(upgradePlanMsg("trashRecovery"));
  const tip = locked
    ? t`Upgrade to ${trashPlan} for trash recovery`
    : inTrash
      ? t`Close trash`
      : label;

  const icon = locked ? (
    <PowerIcon className="text-primary h-4 w-4 shrink-0" />
  ) : (
    <Trash2 className="h-4 w-4 shrink-0 text-current" />
  );

  const shortcut = locked ? undefined : inTrash ? exitKbd : openKbd;

  return (
    <>
      <div
        className={cn(
          "flex w-full items-center",
          collapsed ? "justify-center" : undefined,
        )}
      >
        <Button
          type="button"
          variant={locked ? "ghost" : "ghost-destructive-subtle"}
          size={collapsed ? "icon" : "sm"}
          className={cn(
            "border-0 shadow-none",
            collapsed
              ? "size-8 shrink-0"
              : "h-8 w-full justify-start gap-2 rounded-md px-2",
            locked && "text-foreground",
            inTrash &&
              !locked &&
              "bg-destructive/10 dark:bg-destructive/20 font-semibold",
          )}
          icon={icon}
          text={collapsed ? undefined : label}
          textWrapperClassName={collapsed ? undefined : "text-sm"}
          aria-label={tip}
          aria-pressed={inTrash}
          tooltip={collapsed || locked ? tip : undefined}
          shortcut={shortcut}
          onClick={toggle}
        />
      </div>
      {gate.LimitDialog}
    </>
  );
}
