"use client";

import { useMemo, type ReactNode } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@hvelv/ui/components/card";
import { Checkbox } from "@hvelv/ui/components/checkbox";
import {
  LayoutGrid,
  MessagesSquare,
  MousePointer2,
  PanelLeftClose,
  PanelLeftOpen,
} from "@hvelv/ui/components/icons";
import { cn } from "@hvelv/ui/lib/utils";

import { useLocalStorageQuery } from "@/hooks/query/useLocalStorage";
import {
  dispatchSidebarBehavior,
  SIDEBAR_BEHAVIOR_KEY,
  type SidebarBehavior,
} from "@/lib/sidebarBehavior";
import { persistUiPreferences } from "@/lib/user-preferences/persistUiPreferences";

export type DataroomQAViewMode = "table" | "chat";

export function useRoomQAViewMode() {
  const [view, setView] = useLocalStorageQuery<DataroomQAViewMode>(
    "dataroom-qa-view-mode",
    "table",
  );

  return {
    view,
    setView,
    isChatView: view === "chat",
  };
}

function ExperienceIconPreview({ children }: { children: ReactNode }) {
  return (
    <div className="bg-muted flex h-16 w-16 items-center justify-center rounded-md border">
      {children}
    </div>
  );
}

type ExperienceIconChoiceOption<T extends string> = {
  value: T;
  label: string;
  preview: ReactNode;
};

/** A settings card that picks one option from preview tiles. */
export function ExperienceIconChoiceCard<T extends string>({
  title,
  description,
  fieldLabel,
  value,
  options,
  onSelect,
  ariaLabelPrefix,
}: {
  title: ReactNode;
  description: ReactNode;
  fieldLabel: ReactNode;
  value: T;
  options: ExperienceIconChoiceOption<T>[];
  onSelect: (value: T) => void;
  ariaLabelPrefix: string;
}) {
  const { t } = useLingui();

  return (
    <Card className="gap-0 p-0!">
      <CardHeader className="flex flex-col gap-0 border-b py-2!">
        <CardTitle className="text-base font-medium">{title}</CardTitle>
        <CardDescription className="text-xs">{description}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-y-2 border-b px-6 py-4 last:border-none">
        <div className="flex flex-col gap-2 md:grid md:grid-cols-12">
          <div className="col-span-4 flex flex-col gap-2">
            <span className="text-sm font-medium">{fieldLabel}</span>
          </div>
          <div className="col-span-8 flex flex-col gap-1">
            <div className="flex flex-wrap gap-4">
              {options.map((option) => {
                const isSelected = value === option.value;
                const optionLabel = option.label;
                return (
                  <div
                    key={option.value}
                    role="button"
                    tabIndex={0}
                    onClick={() => onSelect(option.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        onSelect(option.value);
                      }
                    }}
                    className="group focus-visible:ring-primary relative flex flex-col items-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                    aria-label={t`Select ${optionLabel} ${ariaLabelPrefix}`}
                  >
                    <div className="relative">
                      <div className="relative">
                        <div
                          className={cn(
                            "transition-opacity duration-200",
                            isSelected ? "opacity-100" : "opacity-70",
                          )}
                        >
                          {option.preview}
                        </div>
                        {isSelected ? (
                          <div className="ring-primary absolute inset-0 rounded-md ring-2 ring-offset-2" />
                        ) : null}
                      </div>
                      {isSelected ? (
                        <div className="absolute -top-1 -right-1 z-10">
                          <Checkbox
                            checked
                            aria-hidden
                            tabIndex={-1}
                            className="pointer-events-none"
                          />
                        </div>
                      ) : null}
                    </div>
                    <span className="text-sm font-medium">{option.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export function SidebarBehaviorSettings() {
  const { t } = useLingui();
  const [behavior, setBehavior] = useLocalStorageQuery<SidebarBehavior>(
    SIDEBAR_BEHAVIOR_KEY,
    "expanded",
  );

  const options = useMemo(
    () => [
      {
        value: "expanded" as const,
        label: t`Expanded`,
        preview: (
          <ExperienceIconPreview>
            <PanelLeftOpen className="text-muted-foreground h-8 w-8" />
          </ExperienceIconPreview>
        ),
      },
      {
        value: "collapsed" as const,
        label: t`Collapsed`,
        preview: (
          <ExperienceIconPreview>
            <PanelLeftClose className="text-muted-foreground h-8 w-8" />
          </ExperienceIconPreview>
        ),
      },
      {
        value: "expand-on-hover" as const,
        label: t`Expand on hover`,
        preview: (
          <ExperienceIconPreview>
            <MousePointer2 className="text-muted-foreground h-8 w-8" />
          </ExperienceIconPreview>
        ),
      },
    ],
    [t],
  );

  const handleSelect = (newBehavior: SidebarBehavior) => {
    if (behavior === newBehavior) return;

    setBehavior(newBehavior);
    dispatchSidebarBehavior();
    persistUiPreferences({ sidebarBehavior: newBehavior });

    const toastMessage =
      newBehavior === "expanded"
        ? t`Sidebar set to expanded`
        : newBehavior === "collapsed"
          ? t`Sidebar set to collapsed`
          : t`Sidebar set to expand on hover`;

    toast.success(toastMessage);
  };

  return (
    <ExperienceIconChoiceCard
      title={<Trans>Sidebar behavior</Trans>}
      description={
        <Trans>
          Choose your preferred sidebar behavior: expanded, collapsed, or expand
          on hover. This setting only applies to your dashboard.
        </Trans>
      }
      fieldLabel={<Trans>Default state</Trans>}
      value={behavior}
      options={options}
      onSelect={handleSelect}
      ariaLabelPrefix={t`sidebar behavior`}
    />
  );
}

export function DataroomQAViewSettings() {
  const { t } = useLingui();
  const { view, setView } = useRoomQAViewMode();

  const options = useMemo(
    () => [
      {
        value: "table" as const,
        label: t`Table`,
        preview: (
          <ExperienceIconPreview>
            <LayoutGrid className="text-muted-foreground h-8 w-8" />
          </ExperienceIconPreview>
        ),
      },
      {
        value: "chat" as const,
        label: t`Chat`,
        preview: (
          <ExperienceIconPreview>
            <MessagesSquare className="text-muted-foreground h-8 w-8" />
          </ExperienceIconPreview>
        ),
      },
    ],
    [t],
  );

  const handleSelect = (nextView: DataroomQAViewMode) => {
    if (view === nextView) return;
    setView(nextView);
    toast.success(
      nextView === "chat"
        ? t`Data room Q&A set to chat view`
        : t`Data room Q&A set to table view`,
    );
  };

  return (
    <ExperienceIconChoiceCard
      title={<Trans>Data room Q&A</Trans>}
      description={
        <Trans>
          Choose how questions appear when you open Q&A in a data room.
        </Trans>
      }
      fieldLabel={<Trans>View</Trans>}
      value={view}
      options={options}
      onSelect={handleSelect}
      ariaLabelPrefix={t`data room Q&A view`}
    />
  );
}
