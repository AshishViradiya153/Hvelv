import {
  TagColorDot,
  type TagColorDotSize,
} from "@hvelv/ui/components/tagColorDot";

type TagOptionDotProps = {
  color: string | null;
  variant?: "default" | "indicator" | undefined;
  className?: string | undefined;
};

const variantToSize: Record<
  NonNullable<TagOptionDotProps["variant"]>,
  TagColorDotSize
> = {
  default: "md",
  indicator: "indicator",
};

export function TagOptionDot({
  color,
  variant = "default",
  className,
}: TagOptionDotProps) {
  return (
    <TagColorDot
      color={color}
      size={variantToSize[variant]}
      className={className}
    />
  );
}
