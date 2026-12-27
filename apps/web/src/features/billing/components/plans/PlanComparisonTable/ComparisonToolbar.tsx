"use client";

import { Search, X } from "@hvelv/ui/components/icons";
import { cn } from "@hvelv/ui/lib/utils";

import { usePlanMsgs } from "../usePlanMsgs";

export function ComparisonToolbar({
  searchQuery,
  onSearchChange,
  differencesOnly,
  onDifferencesOnlyChange,
  allExpanded,
  onToggleAll,
}: {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  differencesOnly: boolean;
  onDifferencesOnlyChange: (value: boolean) => void;
  allExpanded: boolean;
  onToggleAll: () => void;
}) {
  const messages = usePlanMsgs();

  return (
    <div className="flex flex-wrap items-center gap-2 py-3">
      <div className="relative min-w-40 flex-1">
        <Search
          className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2"
          aria-hidden
        />
        <input
          type="search"
          value={searchQuery}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder={messages.searchFeatures}
          aria-label={messages.searchFeatures}
          className="border-input bg-background focus-visible:ring-ring h-8 w-full rounded-md border pr-8 pl-8 text-xs outline-none focus-visible:ring-2"
        />
        {searchQuery ? (
          <button
            type="button"
            onClick={() => onSearchChange("")}
            aria-label={messages.clearSearch}
            className="text-muted-foreground hover:text-foreground absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden />
          </button>
        ) : null}
      </div>
      <button
        type="button"
        aria-pressed={differencesOnly}
        onClick={() => onDifferencesOnlyChange(!differencesOnly)}
        className={cn(
          "border-input text-muted-foreground hover:text-foreground h-8 cursor-pointer rounded-md border px-3 text-xs font-medium transition-colors",
          differencesOnly &&
            "bg-primary/10 border-primary/40 text-primary hover:text-primary",
        )}
      >
        {messages.differencesOnly}
      </button>
      <button
        type="button"
        onClick={onToggleAll}
        className="border-input text-muted-foreground hover:text-foreground h-8 cursor-pointer rounded-md border px-3 text-xs font-medium transition-colors"
      >
        {allExpanded ? messages.collapseAll : messages.expandAll}
      </button>
    </div>
  );
}
