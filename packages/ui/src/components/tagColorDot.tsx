import { getTagDotColor, TAG_NEUTRAL_DOT_CLASS } from "@hvelv/ui/lib/tagColor";
import { cn } from "@hvelv/ui/lib/utils";

export type TagColorDotSize = "sm" | "md" | "indicator";

const sizeClasses: Record<TagColorDotSize, string> = {
  sm: "size-1.5",
  md: "size-2",
  indicator: "size-2.5",
};

type TagColorDotProps = {
  readonly color: string | null | undefined;
  readonly size?: TagColorDotSize | undefined;
  readonly className?: string | undefined;
};

export function TagColorDot({
  color,
  size = "md",
  className,
}: TagColorDotProps) {
  const dotColor = getTagDotColor(color);

  return (
    <span
      aria-hidden
      className={cn(
        "inline-block shrink-0 rounded-full",
        sizeClasses[size],
        !dotColor && TAG_NEUTRAL_DOT_CLASS,
        className,
      )}
      style={dotColor ? { backgroundColor: dotColor } : undefined}
    />
  );
}
