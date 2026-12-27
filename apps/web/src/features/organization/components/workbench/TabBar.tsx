"use client";

import { useCallback } from "react";
import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { PanelTop, PanelTopClose, Pin, X } from "@hvelv/ui/components/icons";
import {
  Sortable,
  SortableContent,
  SortableItem,
  SortableItemHandle,
} from "@hvelv/ui/components/sortable";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@hvelv/ui/components/tooltip";
import { cn } from "@hvelv/ui/lib/utils";

import type { Tab, TabKind } from "../../shell/types";
import { TabKindIcon } from "./TabKindIcon";
import { useTabActions, useTabChrome, useTabsView } from "./TabsProvider";

/** Placeholder labels are render-time only, never persisted or baked into stored data. */
function useFallbackLabelResolver() {
  const { t } = useLingui();
  return useCallback(
    (kind: TabKind): string => {
      switch (kind) {
        case "document":
          return t`Document`;
        case "link":
          return t`Link`;
        case "dataroom-folder":
        case "org-folder":
        case "personal-folder":
          return t`Folder`;
      }
    },
    [t],
  );
}

function tabName(tab: Tab, fallback: (kind: TabKind) => string): string {
  return tab.label.status === "resolved"
    ? tab.label.name
    : fallback(tab.target.kind);
}

function TabLead({
  tab,
  name,
  pinned,
  onPin,
}: {
  tab: Tab;
  name: string;
  pinned: boolean;
  onPin: () => void;
}) {
  const { t } = useLingui();

  return (
    <span className="relative size-3.5 shrink-0">
      <span
        className={cn(
          "flex size-3.5 items-center justify-center",
          !pinned && "group-hover/tab:invisible",
        )}
      >
        <TabKindIcon
          kind={tab.target.kind}
          documentIcon={
            tab.label.status === "resolved" ? tab.label.icon : undefined
          }
        />
      </span>

      {!pinned && (
        <button
          type="button"
          aria-label={t`Pin ${name}`}
          className="text-muted-foreground hover:text-foreground invisible absolute inset-0 flex cursor-pointer items-center justify-center group-hover/tab:visible"
          onMouseDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation();
            onPin();
          }}
        >
          <Pin className="size-3.5" aria-hidden />
        </button>
      )}
    </span>
  );
}

function TabClose({ name, onClose }: { name: string; onClose: () => void }) {
  const { t } = useLingui();

  return (
    <button
      type="button"
      aria-label={t`Close ${name}`}
      className="text-muted-foreground hover:text-foreground invisible flex size-3.5 shrink-0 cursor-pointer items-center justify-center group-hover/tab:visible"
      onMouseDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation();
        onClose();
      }}
    >
      <X className="size-3.5" aria-hidden />
    </button>
  );
}

function tabClassName(active: boolean, pinned: boolean) {
  return cn(
    "group/tab border-border flex max-w-56 min-w-0 shrink-0 items-center gap-1.5 border-l px-3 py-0 text-xs leading-none transition-colors duration-150",
    active
      ? "bg-muted/50 text-foreground"
      : "text-muted-foreground hover:bg-muted/30 hover:text-foreground",
    !pinned && "italic",
  );
}

export function WorkbenchTabBarToggle() {
  const { t } = useLingui();
  const { tabs } = useTabsView();
  const { tabBarVisible, toggleTabBarVisible } = useTabChrome();

  if (tabs.length === 0) return null;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="text-muted-foreground size-7 shrink-0"
          onClick={toggleTabBarVisible}
          aria-label={tabBarVisible ? t`Hide tabs` : t`Show tabs`}
          icon={
            tabBarVisible ? (
              <PanelTopClose className="size-4" aria-hidden />
            ) : (
              <PanelTop className="size-4" aria-hidden />
            )
          }
        />
      </TooltipTrigger>
      <TooltipContent side="bottom">
        {tabBarVisible ? <Trans>Hide tabs</Trans> : <Trans>Show tabs</Trans>}
      </TooltipContent>
    </Tooltip>
  );
}

/** Pins and previews are separate lists so a drag cannot carry a preview across the pin boundary. */
function TabBlock({
  tabs,
  pinned,
  activeHref,
}: {
  tabs: Tab[];
  pinned: boolean;
  activeHref: string | null;
}) {
  const { closeTab, togglePin, activateTab, reorderPinned, reorderPreviews } =
    useTabActions();
  const fallbackLabel = useFallbackLabelResolver();

  if (tabs.length === 0) return null;

  const onMove = (from: number, to: number) => {
    if (pinned) reorderPinned(from, to);
    else reorderPreviews(from, to);
  };

  return (
    <Sortable
      flatCursor
      preserveSourceOnDrag
      mouseActivationDistance={8}
      value={tabs}
      onMove={({ activeIndex, overIndex }) => onMove(activeIndex, overIndex)}
      orientation="horizontal"
      getItemValue={(tab: Tab) => tab.href}
    >
      <SortableContent className="flex h-7">
        {tabs.map((tab) => {
          const active = tab.href === activeHref;
          const name = tabName(tab, fallbackLabel);

          return (
            <SortableItem key={tab.href} value={tab.href} asChild>
              <div
                role="tab"
                aria-selected={active}
                className={tabClassName(active, pinned)}
              >
                <TabLead
                  tab={tab}
                  name={name}
                  pinned={pinned}
                  onPin={() => togglePin(tab.href)}
                />

                <SortableItemHandle asChild>
                  <button
                    type="button"
                    className="min-w-0 flex-1 cursor-default truncate select-none"
                    onClick={() => activateTab(tab.href)}
                    onDoubleClick={(event) => {
                      event.preventDefault();
                      togglePin(tab.href);
                    }}
                  >
                    {name}
                  </button>
                </SortableItemHandle>

                <TabClose name={name} onClose={() => closeTab(tab.href)} />
              </div>
            </SortableItem>
          );
        })}
      </SortableContent>
    </Sortable>
  );
}

export function TabBar() {
  const { pinned, previews, activeHref } = useTabsView();

  if (pinned.length === 0 && previews.length === 0) return null;

  return (
    <div
      role="tablist"
      className="scrollbar-none flex h-7 overflow-x-auto [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
    >
      <TabBlock tabs={pinned} pinned activeHref={activeHref} />
      <TabBlock tabs={previews} pinned={false} activeHref={activeHref} />
    </div>
  );
}
