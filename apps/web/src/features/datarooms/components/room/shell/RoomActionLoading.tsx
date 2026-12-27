"use client";

import { useLingui } from "@lingui/react/macro";

import { BadgeDropdown } from "@hvelv/ui/components/badgeDropdown";
import { Button } from "@hvelv/ui/components/button";
import {
  ChevronDown,
  Layers,
  ListPlus,
  MessageSquarePlus,
  Users,
} from "@hvelv/ui/components/icons";
import { Kbd, KbdGroup } from "@hvelv/ui/components/kbd";

function shortcut(key: string) {
  return (
    <KbdGroup>
      <Kbd>{key}</Kbd>
    </KbdGroup>
  );
}

export function CreateLinkActionLoading({
  isGroup = false,
}: {
  isGroup?: boolean | undefined;
}) {
  const { t } = useLingui();
  return (
    <div className="inline-flex items-stretch rounded-md shadow-xs [&_button]:shadow-none">
      <Button
        disabled
        text={isGroup ? t`Create group link` : t`Create link`}
        shortcut={shortcut(isGroup ? "G" : "C")}
        className="rounded-r-none border-r-0"
        innerClassName="rounded-r-none"
      />
      <Button
        variant="default"
        size="icon"
        disabled
        className="border-primary-foreground/25 rounded-l-none border-l"
        innerClassName="rounded-l-none"
        aria-label={t`More create link options`}
        tooltip={t`More create link options`}
        icon={<ChevronDown className="h-4 w-4" />}
      />
    </div>
  );
}

export function CreateGroupButtonLoading() {
  const { t } = useLingui();
  return (
    <span className="inline-flex items-center">
      <Button
        disabled
        text={t`Create Group`}
        icon={<Users className="h-4 w-4" />}
        shortcut={shortcut("G")}
      />
    </span>
  );
}

export function QAPageActionsLoading() {
  const { t } = useLingui();
  return (
    <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-3">
      <BadgeDropdown
        value="disabled"
        options={[{ label: t`Disabled Q&A`, value: "disabled" }]}
        onValueChange={() => {}}
        disabled
        align="start"
        dropdownIcon={<ChevronDown className="h-3 w-3" />}
      />
      <Button
        disabled
        icon={<MessageSquarePlus className="h-4 w-4" />}
        text={t`Add Q&A`}
        shortcut={shortcut("N")}
      />
    </div>
  );
}

export function TasksPageActionsLoading() {
  const { t } = useLingui();
  return (
    <div className="flex items-center gap-1.5 sm:gap-2">
      <Button
        variant="outline"
        size="icon"
        disabled
        icon={<Layers className="h-4 w-4" />}
        aria-label={t`Add section`}
        tooltip={t`Add section`}
        className="sm:hidden"
      />
      <Button
        variant="outline"
        disabled
        text={t`Add section`}
        icon={<Layers className="h-4 w-4" />}
        className="hidden sm:inline-flex"
      />
      <Button
        disabled
        text={t`Create task`}
        icon={<ListPlus className="h-4 w-4" />}
        shortcut={shortcut("N")}
      />
    </div>
  );
}
