import { cva } from "class-variance-authority";

export const badgeVariants = cva(
  "inline-flex items-center rounded-full border border-transparent px-2.5 py-0.5 text-xs font-medium",
  {
    variants: {
      variant: {
        default: "bg-secondary text-secondary-foreground",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        outline: "bg-transparent text-foreground border-border",
        info: "bg-info/10 text-info",
        success: "bg-success/10 text-success",
        warning: "bg-warning/10 text-warning",
        caution: "bg-caution/10 text-caution",
        destructive: "bg-destructive/10 text-destructive",
        neutral: "bg-muted text-muted-foreground",
        brand: "bg-primary/10 text-primary",
      },
      size: {
        xs: "h-[22px] px-1.5 py-0.5 text-xs",
        small: "px-2.5 py-0.5 text-xs",
        large: "rounded-full px-3 py-0.5 text-sm",
      },
      dot: {
        true: "-ml-0.5 mr-1.5 h-2 w-2 rounded-full",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "small",
    },
  },
);
