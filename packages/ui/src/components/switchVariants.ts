import { cva } from "class-variance-authority";

export const switchVariants = cva(
  "peer data-[state=checked]:bg-primary data-[state=unchecked]:bg-input focus-visible:border-ring focus-visible:ring-ring/80 dark:data-[state=unchecked]:bg-input/80 relative inline-flex shrink-0 items-center rounded-full border border-transparent shadow-xs transition-all outline-none focus-visible:ring-[1px]",
  {
    variants: {
      size: {
        sm: "h-4 w-6.5",
        md: "h-[1.15rem] w-8",
        lg: "h-7 w-12",
      },
      isDisabled: {
        true: "disabled:cursor-not-allowed disabled:opacity-50",
        false: "",
      },
    },
    defaultVariants: {
      size: "md",
      isDisabled: false,
    },
  },
);
