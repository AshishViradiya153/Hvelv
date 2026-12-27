"use client";

import { useCallback, useMemo, type ReactNode } from "react";

import { Button } from "@hvelv/ui/components/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@hvelv/ui/components/card";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@hvelv/ui/components/dropdownMenu";
import { ChevronDown } from "@hvelv/ui/components/icons";
import { ToggleGroup, ToggleGroupItem } from "@hvelv/ui/components/toggleGroup";

import type { DocVersion } from "@/features/content/server";

import { EmptyState } from "../EmptyState";
import { useAnalyticsChartMessages } from "../useAnalyticsChartMessages";
import {
  resolveActiveVersionNumbers,
  resolveToggledVersion,
} from "./versionSelection";

const MAX_INLINE_VERSIONS = 4;
const INLINE_BEFORE_OVERFLOW = 3;

interface ChartVersionButtonsProps {
  versions: DocVersion[];
  selectedVersionNumbers: ReadonlySet<number>;
  hasUserInteracted: boolean;
  defaultVersionNumber: number | null;
  onSelect: (versionNumber: number) => void;
}

export function ChartVersionButtons({
  versions,
  selectedVersionNumbers,
  hasUserInteracted,
  defaultVersionNumber,
  onSelect,
}: ChartVersionButtonsProps) {
  const messages = useAnalyticsChartMessages();

  const activeNumbers = useMemo(
    () =>
      resolveActiveVersionNumbers(
        versions.map((version) => version.versionNumber),
        selectedVersionNumbers,
        hasUserInteracted,
        defaultVersionNumber,
      ),
    [versions, selectedVersionNumbers, hasUserInteracted, defaultVersionNumber],
  );

  const selectedValues = useMemo(
    () =>
      versions
        .filter((version) => activeNumbers.has(version.versionNumber))
        .map((version) => String(version.versionNumber)),
    [versions, activeNumbers],
  );

  const handleGroupChange = useCallback(
    (next: string[]) => {
      const changed = resolveToggledVersion(selectedValues, next);
      if (changed !== undefined) {
        onSelect(changed);
      }
    },
    [selectedValues, onSelect],
  );

  const overflow = versions.length > MAX_INLINE_VERSIONS;
  const inlineVersions = overflow
    ? versions.slice(0, INLINE_BEFORE_OVERFLOW)
    : versions;
  const hiddenVersions = overflow ? versions.slice(INLINE_BEFORE_OVERFLOW) : [];
  const hiddenSelectedCount = hiddenVersions.filter((version) =>
    activeNumbers.has(version.versionNumber),
  ).length;

  return (
    <div className="max-w-full min-w-0">
      <div className="flex w-fit items-center gap-1.5">
        <ToggleGroup
          type="multiple"
          value={selectedValues}
          onValueChange={handleGroupChange}
          variant="outline"
          size="sm"
          aria-label={messages.selectVersion}
        >
          {inlineVersions.map((version) => (
            <ToggleGroupItem
              key={version.versionNumber}
              value={String(version.versionNumber)}
              tooltip={version.isPrimary ? messages.primaryVersion : undefined}
              className="relative px-2"
            >
              <span>{`v${version.versionNumber}`}</span>
              {version.isPrimary && (
                <>
                  <span className="bg-primary ring-background absolute -top-0.5 -right-0.5 size-2 rounded-full ring-2" />
                  <span className="sr-only">({messages.primaryVersion})</span>
                </>
              )}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {overflow && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant={hiddenSelectedCount > 0 ? "default" : "outline"}
                size="sm"
                text={`+${hiddenVersions.length}`}
                icon={<ChevronDown className="size-4" />}
                aria-label={messages.selectVersion}
              />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>{messages.selectVersion}</DropdownMenuLabel>
              {versions.map((version) => (
                <DropdownMenuCheckboxItem
                  key={version.versionNumber}
                  checked={activeNumbers.has(version.versionNumber)}
                  onCheckedChange={() => onSelect(version.versionNumber)}
                >
                  {`v${version.versionNumber}`}
                  {version.isPrimary ? ` · ${messages.primaryVersion}` : null}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </div>
  );
}

interface VersionEmptyCardProps {
  title: string;
  message: string;
  versions: DocVersion[];
  selectedVersionNumbers: ReadonlySet<number>;
  hasUserInteracted: boolean;
  defaultVersionNumber: number | null;
  onSelect: (versionNumber: number) => void;
  timelineSlot?: ReactNode | undefined;
}

/** "Select a version" empty state shared by the analytics charts: shown
 * after the user deselects every version. */
export function VersionEmptyCard({
  title,
  message,
  versions,
  selectedVersionNumbers,
  hasUserInteracted,
  defaultVersionNumber,
  onSelect,
  timelineSlot,
}: VersionEmptyCardProps) {
  return (
    <>
      <Card className="bg-background gap-3 py-4">
        <CardHeader className="px-4">
          <CardTitle>{title}</CardTitle>
        </CardHeader>
        <CardContent className="px-4">
          <EmptyState message={message} />
          <div className="flex justify-center pb-2">
            <ChartVersionButtons
              versions={versions}
              selectedVersionNumbers={selectedVersionNumbers}
              hasUserInteracted={hasUserInteracted}
              defaultVersionNumber={defaultVersionNumber}
              onSelect={onSelect}
            />
          </div>
        </CardContent>
      </Card>
      {timelineSlot}
    </>
  );
}
