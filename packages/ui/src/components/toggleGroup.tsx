"use client";

import * as React from "react";
import { type VariantProps } from "class-variance-authority";
import { ToggleGroup as ToggleGroupPrimitive } from "radix-ui";

import { cn } from "../lib/utils";
import { toggleVariants } from "./toggleVariants";
import { Tooltip, TooltipContent, TooltipTrigger } from "./tooltip";

const ToggleGroupContext = React.createContext<
  VariantProps<typeof toggleVariants> & {
    spacing?: number | undefined;
  }
>({
  size: "default",
  variant: "default",
  spacing: 0,
});

function ToggleGroup({
  className,
  variant,
  size,
  spacing = 0,
  children,
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Root> &
  VariantProps<typeof toggleVariants> & {
    spacing?: number | undefined;
  }) {
  const contextValue = React.useMemo(
    () => ({ variant, size, spacing }),
    [variant, size, spacing],
  );

  return (
    <ToggleGroupPrimitive.Root
      data-slot="toggle-group"
      data-variant={variant}
      data-size={size}
      data-spacing={spacing}
      style={{ "--gap": spacing } as React.CSSProperties}
      className={cn(
        "group/toggle-group flex w-fit items-center gap-[--spacing(var(--gap))] rounded-md data-[spacing=default]:data-[variant=outline]:shadow-xs",
        className,
      )}
      {...props}
    >
      <ToggleGroupContext.Provider value={contextValue}>
        {children}
      </ToggleGroupContext.Provider>
    </ToggleGroupPrimitive.Root>
  );
}

interface ToggleGroupItemProps
  extends
    React.ComponentProps<typeof ToggleGroupPrimitive.Item>,
    VariantProps<typeof toggleVariants> {
  readonly text?: string | undefined;
  readonly icon?: React.ReactNode | undefined;
  readonly shortcut?: string | React.ReactNode | undefined;
  readonly disabledTooltip?: string | undefined;
  readonly tooltip?: string | undefined;
  readonly right?: React.ReactNode | undefined;
  readonly textWrapperClassName?: string | undefined;
  readonly shortcutClassName?: string | undefined;
}

function ToggleGroupItem({
  className,
  children,
  variant,
  size,
  text,
  icon,
  shortcut,
  disabledTooltip,
  tooltip,
  right,
  textWrapperClassName,
  shortcutClassName,
  ...props
}: ToggleGroupItemProps) {
  const context = React.useContext(ToggleGroupContext);
  const fallbackName = text == null && icon != null ? tooltip : undefined;
  const disabledName =
    text == null && icon != null ? disabledTooltip : undefined;

  const content = (
    <ToggleGroupPrimitive.Item
      aria-label={props["aria-label"] ?? fallbackName}
      data-slot="toggle-group-item"
      data-variant={context.variant || variant}
      data-size={context.size || size}
      data-spacing={context.spacing}
      className={cn(
        toggleVariants({
          variant: context.variant || variant,
          size: context.size || size,
        }),
        "w-auto min-w-0 shrink-0 px-3 focus:z-10 focus-visible:z-10",
        "data-[spacing=0]:rounded-none data-[spacing=0]:shadow-none data-[spacing=0]:first:rounded-l-md data-[spacing=0]:last:rounded-r-md data-[spacing=0]:data-[variant=outline]:border-l-0 data-[spacing=0]:data-[variant=outline]:first:border-l",
        className,
      )}
      {...props}
    >
      {/* Content mirroring Button layout */}
      {icon}
      {(text || typeof children === "string") && (
        <div
          className={cn(
            "min-w-0 truncate",
            shortcut && "flex-1 text-left",
            textWrapperClassName,
          )}
        >
          {text ?? (typeof children === "string" ? children : undefined)}
        </div>
      )}
      {shortcut &&
        (typeof shortcut === "string" ? (
          <kbd
            className={cn(
              "hidden rounded px-2 py-0.5 text-xs font-light transition-all duration-75 md:inline-block",
              {
                "bg-primary/10 text-primary-foreground group-hover:bg-primary/20":
                  (context.variant || variant) === "default",
                "bg-muted text-muted-foreground group-hover:bg-muted/80":
                  (context.variant || variant) === "outline",
              },
              shortcutClassName,
            )}
          >
            {shortcut}
          </kbd>
        ) : (
          <span className="hidden md:contents">{shortcut}</span>
        ))}
      {right}
      {text || typeof children === "string" ? null : children}
    </ToggleGroupPrimitive.Item>
  );

  if (disabledTooltip && props.disabled) {
    const disabledItem = (
      <ToggleGroupPrimitive.Item
        {...props}
        aria-label={props["aria-label"] ?? disabledName}
        aria-disabled="true"
        data-slot="toggle-group-item"
        data-variant={context.variant || variant}
        data-size={context.size || size}
        data-spacing={context.spacing}
        onClick={(event) => event.preventDefault()}
        className={cn(
          toggleVariants({
            variant: context.variant || variant,
            size: context.size || size,
          }),
          "w-auto min-w-0 shrink-0 px-3 focus:z-10 focus-visible:z-10",
          "data-[spacing=0]:rounded-none data-[spacing=0]:shadow-none data-[spacing=0]:first:rounded-l-md data-[spacing=0]:last:rounded-r-md data-[spacing=0]:data-[variant=outline]:border-l-0 data-[spacing=0]:data-[variant=outline]:first:border-l",
          "cursor-not-allowed opacity-50",
          className,
        )}
      >
        {icon}
        {(text || typeof children === "string") && (
          <div
            className={cn(
              "min-w-0 truncate",
              shortcut && "flex-1 text-left",
              textWrapperClassName,
            )}
          >
            {text ?? (typeof children === "string" ? children : undefined)}
          </div>
        )}
        {shortcut &&
          (typeof shortcut === "string" ? (
            <kbd
              className={cn(
                "hidden rounded px-2 py-0.5 text-xs font-light md:inline-block",
                shortcutClassName,
              )}
            >
              {shortcut}
            </kbd>
          ) : (
            <span className="hidden md:contents">{shortcut}</span>
          ))}
        {right}
        {text || typeof children === "string" ? null : children}
      </ToggleGroupPrimitive.Item>
    );

    return (
      <Tooltip>
        <TooltipTrigger asChild>{disabledItem}</TooltipTrigger>
        <TooltipContent>
          <p>{disabledTooltip}</p>
        </TooltipContent>
      </Tooltip>
    );
  }

  if (tooltip && !props.disabled) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>{content}</TooltipTrigger>
        <TooltipContent shortcut={shortcut}>
          <p>{tooltip}</p>
        </TooltipContent>
      </Tooltip>
    );
  }

  return content;
}

export { ToggleGroup, ToggleGroupItem };
