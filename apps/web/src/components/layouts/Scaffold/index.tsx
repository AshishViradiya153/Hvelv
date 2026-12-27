import type { HTMLAttributes, ReactNode, Ref } from "react";

import { cn } from "@hvelv/ui/lib/utils";

const PADDING_CLASSES = "px-4 @lg:px-6 @xl:px-10";
const SMALL_PADDING_CLASSES = "px-4";

/** Top-level child right after a layout. */
export const ScaffoldContainer = ({
  className,
  bottomPadding,
  size = "default",
  ref,
  ...props
}: HTMLAttributes<HTMLDivElement> & {
  bottomPadding?: boolean | undefined;
  size?: "small" | "default" | "large" | "full" | undefined;
  ref?: Ref<HTMLDivElement> | undefined;
}) => {
  const maxWidthClass = {
    small: "max-w-[1024px]",
    default: "max-w-[1280px]",
    large: "max-w-[1600px]",
    full: "max-w-none",
  }[size];

  const paddingClass =
    size === "small" ? SMALL_PADDING_CLASSES : PADDING_CLASSES;

  return (
    <div
      ref={ref}
      {...props}
      className={cn(
        "mx-auto w-full",
        maxWidthClass,
        paddingClass,
        bottomPadding && "pb-16",
        className,
      )}
    />
  );
};

/** Header title; prefer composing via PageLayout -> PageHeader. */
export const ScaffoldTitle = ({
  className,
  children,
  ref,
  ...props
}: HTMLAttributes<HTMLHeadingElement> & {
  children?: ReactNode;
  ref?: Ref<HTMLHeadingElement> | undefined;
}) => {
  return (
    <h1 ref={ref} {...props} className={cn(className)}>
      {children}
    </h1>
  );
};

/** Header description; prefer composing via PageLayout -> PageHeader. */
export const ScaffoldDescription = ({
  className,
  ref,
  ...props
}: HTMLAttributes<HTMLHeadingElement> & {
  ref?: Ref<HTMLHeadingElement> | undefined;
}) => {
  return (
    <p
      ref={ref}
      {...props}
      className={cn("text-muted-foreground text-sm", className)}
    />
  );
};

export const ScaffoldSection = ({
  className,
  isFullWidth,
  ref,
  ...props
}: HTMLAttributes<HTMLDivElement> & {
  isFullWidth?: boolean | undefined;
  ref?: Ref<HTMLDivElement> | undefined;
}) => {
  return (
    <div
      ref={ref}
      {...props}
      className={cn(
        "flex flex-col py-6 first:pt-12",
        isFullWidth ? "w-full" : "gap-3 md:grid-cols-12 lg:grid",
        className,
      )}
    />
  );
};

export const ScaffoldSectionContent = ({
  className,
  ref,
  ...props
}: HTMLAttributes<HTMLDivElement> & {
  ref?: Ref<HTMLDivElement> | undefined;
}) => {
  return (
    <div
      ref={ref}
      {...props}
      className={cn(
        "col-span-8 xl:col-span-7",
        "flex flex-col gap-6",
        className,
      )}
    />
  );
};
