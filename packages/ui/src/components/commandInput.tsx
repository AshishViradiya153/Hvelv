import * as React from "react";

import { Search } from "@hvelv/ui/components/icons";
import { cn } from "@hvelv/ui/lib/utils";

interface CommandInputProps extends React.ComponentProps<"input"> {
  readonly placeholder?: string | undefined;
  readonly className?: string | undefined;
  readonly "aria-controls"?: string | undefined;
  readonly "aria-expanded"?: boolean | undefined;
  readonly "aria-activedescendant"?: string | undefined;
}

export function CommandInput({
  className,
  placeholder = "Search...",
  "aria-controls": ariaControls,
  "aria-expanded": ariaExpanded,
  "aria-activedescendant": ariaActiveDescendant,
  ref,
  ...props
}: CommandInputProps) {
  return (
    <div className="flex items-center px-2">
      <Search className="h-4 w-4 shrink-0 opacity-50" aria-hidden="true" />
      <input
        ref={ref}
        className={cn(
          "placeholder:text-muted-foreground focus-visible:ring-ring/60 flex h-9 w-full rounded-md border-none bg-transparent px-3 py-3 text-xs outline-none focus-visible:ring-2 focus-visible:ring-inset disabled:cursor-not-allowed disabled:opacity-50",
          className,
        )}
        placeholder={placeholder}
        autoComplete="off"
        autoCorrect="off"
        spellCheck="false"
        aria-autocomplete="list"
        aria-controls={ariaControls}
        aria-expanded={ariaExpanded ?? false}
        aria-activedescendant={ariaActiveDescendant}
        role="combobox"
        {...props}
      />
    </div>
  );
}

CommandInput.displayName = "CommandInput";
