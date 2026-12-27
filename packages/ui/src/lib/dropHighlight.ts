export type DropHighlight = "none" | "valid" | "invalid";

export type DropHighlightVariant = "table" | "tree";

export function getDropHighlightClassName(
  highlight: DropHighlight,
  variant: DropHighlightVariant = "table",
): string {
  if (highlight === "valid") {
    if (variant === "tree") {
      return "bg-primary/20 ring-primary/70 shadow-md ring-2 ring-inset [&_svg]:text-primary";
    }
    return "bg-primary/15 ring-primary/70 z-10 shadow-md ring-2 ring-inset";
  }
  if (highlight === "invalid") {
    return "bg-destructive/10 ring-destructive/60 ring-2 ring-inset";
  }
  return "";
}
