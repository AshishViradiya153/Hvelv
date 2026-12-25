import { cva } from "class-variance-authority";

const TEXTURE_SHEEN =
  "bg-linear-to-b from-white/25 via-white/0 to-black/10 dark:from-white/20 dark:via-white/0 dark:to-black/25";

const TEXTURE_SHELL_LIGHT =
  "bg-linear-to-b from-black/5 to-black/20 dark:from-white/15 dark:to-black/50";

const TEXTURE_PRESS =
  "enabled:hover:shadow-md enabled:active:translate-y-px enabled:active:shadow-xs";

export const buttonOuterVariants = cva(
  "group inline-flex shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-md transition-all duration-300 ease-in-out outline-none focus-visible:border-ring focus-visible:ring-[1px] focus-visible:ring-ring/80 disabled:cursor-not-allowed aria-disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        shine: `relative overflow-hidden border border-primary/50 bg-primary shadow-lg transition-all duration-300 ease-out enabled:hover:bg-primary/90 enabled:hover:shadow-xl enabled:hover:scale-[1.02] enabled:active:scale-[0.99] before:pointer-events-none before:absolute before:inset-0 before:content-[''] before:bg-linear-to-r before:from-transparent before:via-white/25 before:to-transparent before:translate-x-[-100%] before:transition-transform before:duration-500 before:ease-out enabled:hover:before:translate-x-[100%] ${TEXTURE_PRESS}`,
        default: `border border-primary/40 bg-linear-to-b from-white/60 via-primary/40 to-primary/70 shadow-xs dark:from-white/30 dark:via-primary/50 dark:to-primary/80 ${TEXTURE_PRESS}`,
        destructive: `border border-destructive/40 bg-linear-to-b from-white/50 via-destructive/40 to-destructive/70 shadow-xs dark:from-white/25 dark:via-destructive/50 dark:to-destructive/80 ${TEXTURE_PRESS}`,
        secondary: `border border-border/70 ${TEXTURE_SHELL_LIGHT} shadow-xs ${TEXTURE_PRESS}`,
        outline: `border border-border/70 ${TEXTURE_SHELL_LIGHT} shadow-xs ${TEXTURE_PRESS}`,
        "outline-destructive": `border border-border/70 ${TEXTURE_SHELL_LIGHT} shadow-xs enabled:hover:border-destructive/60 ${TEXTURE_PRESS}`,
        ghost: "border border-transparent bg-transparent p-0",
        link: "border border-transparent bg-transparent p-0",
        "ghost-destructive": "border border-transparent bg-transparent p-0",
        "ghost-destructive-subtle":
          "border border-transparent bg-transparent p-0",
      },
      size: {
        default: "h-9",
        sm: "h-8",
        lg: "h-10",
        xl: "h-11",
        icon: "size-8",
        xs: "size-[22px]",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "sm",
    },
  },
);

export const buttonInnerVariants = cva(
  "flex h-full w-full items-center justify-center gap-2 rounded-[calc(var(--radius-md)-1px)] text-sm font-medium whitespace-nowrap transition-all duration-300 ease-in-out [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        shine: `bg-primary ${TEXTURE_SHEEN} text-primary-foreground font-semibold group-hover:bg-primary/90 [&_svg]:text-primary-foreground [&_svg]:drop-shadow-sm`,
        default: `bg-primary ${TEXTURE_SHEEN} text-primary-foreground group-hover:brightness-110 group-active:brightness-95`,
        destructive: `bg-linear-to-b from-destructive to-destructive/85 ${TEXTURE_SHEEN} text-white group-hover:from-destructive/90 group-hover:to-destructive/70 group-active:from-destructive group-active:to-destructive/95`,
        secondary:
          "bg-linear-to-b from-white/80 to-muted/50 text-foreground group-hover:from-muted/40 group-hover:to-muted/60 group-active:from-muted/60 group-active:to-muted/70 dark:from-neutral-800 dark:to-neutral-700/50 dark:group-hover:from-neutral-700 dark:group-hover:to-neutral-700/60 dark:group-active:from-neutral-800 dark:group-active:to-neutral-700",
        outline:
          "bg-background bg-linear-to-b from-white/70 via-white/0 to-muted/50 group-hover:from-muted/30 group-hover:to-muted/50 group-active:from-muted/50 group-active:to-muted/70 dark:from-white/10 dark:via-white/0 dark:to-black/20 dark:group-hover:from-white/15 dark:group-hover:to-black/30",
        "outline-destructive":
          "bg-background bg-linear-to-b from-white/60 via-white/0 to-destructive/10 text-foreground group-hover:bg-destructive group-hover:from-destructive group-hover:to-destructive/90 group-hover:text-white group-active:brightness-90 dark:from-white/10 dark:via-white/0 dark:to-destructive/20",
        ghost: "bg-transparent",
        link: "bg-transparent text-primary underline-offset-4",
        "ghost-destructive": "bg-transparent",
        "ghost-destructive-subtle": "bg-transparent text-destructive",
      },
      size: {
        default: "px-4 has-[>svg]:px-3",
        sm: "gap-1.5 px-3 has-[>svg]:px-2.5",
        lg: "px-6 has-[>svg]:px-4",
        xl: "px-8 has-[>svg]:px-4",
        icon: "p-0",
        xs: "p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "sm",
    },
  },
);

/** Single-layer (non-textured) styles. `enabled:` not `hover:` so asChild elements still react. */
export const buttonVariants = cva(
  "group inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-md text-sm font-medium whitespace-nowrap transition-all duration-200 outline-none focus-visible:border-ring focus-visible:ring-[1px] focus-visible:ring-ring/80 disabled:cursor-not-allowed aria-disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        shine: `relative overflow-hidden border border-primary/50 bg-primary text-primary-foreground font-semibold shadow-lg transition-all duration-300 ease-out enabled:hover:bg-primary/90 enabled:hover:shadow-xl enabled:hover:scale-[1.02] enabled:active:scale-[0.99] before:pointer-events-none before:absolute before:inset-0 before:content-[''] before:bg-linear-to-r before:from-transparent before:via-white/25 before:to-transparent before:translate-x-[-100%] before:transition-transform before:duration-500 before:ease-out enabled:hover:before:translate-x-[100%] [&_svg]:text-primary-foreground [&_svg]:drop-shadow-sm`,
        default: `bg-primary ${TEXTURE_SHEEN} text-primary-foreground shadow-xs enabled:hover:brightness-110 enabled:active:brightness-95 enabled:active:translate-y-px`,
        destructive: `bg-destructive ${TEXTURE_SHEEN} text-white shadow-xs enabled:hover:brightness-110 enabled:active:brightness-95 enabled:active:translate-y-px focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40`,
        secondary:
          "border border-border/70 bg-muted/40 bg-linear-to-b from-white/50 via-white/0 to-black/5 text-foreground shadow-xs enabled:hover:brightness-[1.04] enabled:active:brightness-95 enabled:active:translate-y-px dark:from-white/10 dark:via-white/0 dark:to-black/20",
        outline:
          "border border-border/70 bg-background bg-linear-to-b from-white/60 via-white/0 to-muted/40 shadow-xs enabled:hover:brightness-[1.03] enabled:hover:text-foreground enabled:active:brightness-95 enabled:active:translate-y-px dark:from-white/10 dark:via-white/0 dark:to-black/20",
        ghost: "enabled:hover:bg-accent enabled:hover:text-accent-foreground",
        link: "text-primary underline-offset-4 enabled:hover:underline",
        "outline-destructive":
          "border border-border/70 bg-background shadow-xs enabled:hover:border-destructive enabled:hover:bg-destructive enabled:hover:text-white",
        "ghost-destructive":
          "enabled:hover:bg-destructive enabled:hover:text-white",
        "ghost-destructive-subtle":
          "text-destructive enabled:hover:bg-destructive/10 enabled:hover:text-destructive dark:enabled:hover:bg-destructive/20 dark:enabled:hover:text-destructive",
      },
      size: {
        default: "h-9 px-4 py-2 has-[>svg]:px-3",
        sm: "h-8 rounded-md gap-1.5 px-3 has-[>svg]:px-2.5",
        lg: "h-10 rounded-md px-6 has-[>svg]:px-4",
        xl: "h-11 px-8 has-[>svg]:px-4",
        icon: "size-8",
        xs: "size-[22px]",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "sm",
    },
  },
);

const TEXTURED_VARIANTS = new Set([
  "default",
  "destructive",
  "secondary",
  "outline",
  "outline-destructive",
  "shine",
]);

export function isTexturedVariant(variant: string | null | undefined) {
  if (variant == null) return true;
  return TEXTURED_VARIANTS.has(variant);
}
