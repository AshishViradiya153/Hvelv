import * as React from "react";
import TextareaAutosizeLib from "react-textarea-autosize";

import { cn } from "../lib/utils";

type TextareaAutosizeProps = Omit<
  React.ComponentProps<typeof TextareaAutosizeLib>,
  "className" | "maxRows" | "minRows" | "onHeightChange" | "cacheMeasurements"
> & {
  className?: string | undefined;
  maxRows?: number | undefined;
  minRows?: number | undefined;
  onHeightChange?:
    ((height: number, meta: { rowHeight: number }) => void) | undefined;
  cacheMeasurements?: boolean | undefined;
};

function TextareaAutosize({
  className,
  maxRows,
  minRows = 1,
  onHeightChange,
  cacheMeasurements = false,
  ref,
  ...props
}: TextareaAutosizeProps) {
  return (
    <TextareaAutosizeLib
      ref={ref}
      data-slot="textarea-autosize"
      className={cn(
        "border-input placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/80 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive dark:bg-input/30 flex w-full resize-none rounded-md border bg-transparent px-3 py-2 text-base shadow-xs transition-[color,box-shadow] outline-none focus-visible:ring-[1px] disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
        className,
      )}
      {...(maxRows !== undefined ? { maxRows } : {})}
      minRows={minRows}
      {...(onHeightChange !== undefined ? { onHeightChange } : {})}
      cacheMeasurements={cacheMeasurements}
      {...props}
    />
  );
}

TextareaAutosize.displayName = "TextareaAutosize";

export { TextareaAutosize };
export type { TextareaAutosizeProps };
