import * as React from "react";
import { type VariantProps } from "class-variance-authority";
import { Slot as SlotPrimitive } from "radix-ui";

import { cn } from "@hvelv/ui/lib/utils";

import {
  buttonInnerVariants,
  buttonOuterVariants,
  buttonVariants,
  isTexturedVariant,
} from "./buttonVariants";
import { Spinner } from "./spinner";
import { Tooltip, TooltipContent, TooltipTrigger } from "./tooltip";

interface ButtonProps
  extends React.ComponentProps<"button">, VariantProps<typeof buttonVariants> {
  readonly asChild?: boolean | undefined;
  readonly text?: string | React.ReactNode | undefined;
  readonly icon?: React.ReactNode | undefined;
  readonly shortcut?: string | React.ReactNode | undefined;
  readonly disabledTooltip?: string | undefined;
  readonly tooltip?: string | undefined;
  readonly tooltipSide?: "top" | "right" | "bottom" | "left" | undefined;
  readonly loading?: boolean | undefined;
  readonly right?: React.ReactNode | undefined;
  readonly textWrapperClassName?: string | undefined;
  readonly shortcutClassName?: string | undefined;
  readonly innerClassName?: string | undefined;
  readonly rounded?: boolean | undefined;
}

function Button({
  text,
  variant = "default",
  className,
  textWrapperClassName,
  shortcutClassName,
  innerClassName,
  loading,
  icon,
  shortcut,
  disabledTooltip,
  tooltip,
  tooltipSide,
  right,
  asChild = false,
  size,
  rounded = false,
  ref,
  ...props
}: ButtonProps) {
  const isInteractionDisabled = props.disabled || loading;
  const doubleLayer = isTexturedVariant(variant) && !asChild;
  const fullRound =
    rounded ||
    (typeof className === "string" &&
      /(^|\s)rounded-full(\s|$)/.test(className));
  const innerLayerClass = doubleLayer
    ? cn(
        buttonInnerVariants({ variant, size }),
        fullRound && "rounded-full",
        innerClassName,
      )
    : undefined;
  const wrap = (node: React.ReactNode) =>
    doubleLayer ? <span className={innerLayerClass}>{node}</span> : node;
  const sharedClassName = cn(
    doubleLayer
      ? buttonOuterVariants({ variant, size })
      : buttonVariants({ variant, size }),
    fullRound && "rounded-full",
    !doubleLayer &&
      props.disabled &&
      "border-input bg-muted text-muted-foreground outline-none",
    isInteractionDisabled && "cursor-not-allowed",
    className,
  );

  const { children: slotChild, ...restProps } = props;
  const label = text ?? (asChild ? undefined : slotChild);

  const tooltipAriaLabel =
    props["aria-label"] ??
    (label == null && icon != null ? (tooltip ?? disabledTooltip) : undefined);

  const baseProps = {
    ref,
    "data-slot": "button",
    type: props.type ?? "button",
    className: sharedClassName,
    disabled: isInteractionDisabled,
    "aria-busy": loading || undefined,
    ...(tooltipAriaLabel ? { "aria-label": tooltipAriaLabel } : {}),
  };
  const sharedProps = asChild
    ? {
        ...baseProps,
        ...props,
        className: sharedClassName,
        disabled: isInteractionDisabled,
        "aria-busy": loading || undefined,
      }
    : {
        ...baseProps,
        ...restProps,
        className: sharedClassName,
        disabled: isInteractionDisabled,
        "aria-busy": loading || undefined,
      };

  if (disabledTooltip && props.disabled) {
    const {
      onClick: _onClick,
      onKeyDown,
      disabled: _disabled,
      ...rest
    } = restProps;
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            {...rest}
            ref={ref}
            data-slot="button"
            type={props.type ?? "button"}
            className={cn(
              sharedClassName,
              "cursor-not-allowed opacity-50",
              !doubleLayer &&
                variant === "outline" &&
                "border-transparent bg-transparent",
            )}
            aria-busy={loading || undefined}
            aria-disabled="true"
            {...(tooltipAriaLabel ? { "aria-label": tooltipAriaLabel } : {})}
            onClick={undefined}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
              }
              onKeyDown?.(event);
            }}
          >
            {wrap(
              <>
                {icon}
                {label != null &&
                  (typeof label === "string" ? (
                    <div
                      className={cn(
                        shortcut
                          ? "min-w-0 flex-1 truncate text-left"
                          : "shrink-0",
                        textWrapperClassName,
                      )}
                    >
                      {label}
                    </div>
                  ) : (
                    label
                  ))}
                {shortcut != null &&
                  (typeof shortcut === "string" ? (
                    <kbd
                      className={cn(
                        "border-input bg-muted text-muted-foreground hidden rounded border px-2 py-0.5 text-xs font-light md:inline-block",
                        variant === "outline" && "bg-muted",
                        shortcutClassName,
                      )}
                    >
                      {shortcut}
                    </kbd>
                  ) : (
                    <span className="hidden md:contents">{shortcut}</span>
                  ))}
              </>,
            )}
          </button>
        </TooltipTrigger>
        <TooltipContent {...(tooltipSide ? { side: tooltipSide } : {})}>
          <p>{disabledTooltip}</p>
        </TooltipContent>
      </Tooltip>
    );
  }

  if (asChild) {
    return <SlotPrimitive.Slot {...sharedProps} />;
  }

  const content = wrap(
    <>
      {loading ? <Spinner /> : icon != null ? icon : null}
      {label != null &&
        (typeof label === "string" ? (
          <div
            className={cn(
              "min-w-0 truncate",
              shortcut && "flex-1 text-left",
              textWrapperClassName,
            )}
          >
            {label}
          </div>
        ) : (
          label
        ))}
      {shortcut != null &&
        !tooltip &&
        (typeof shortcut === "string" ? (
          <kbd
            className={cn(
              "hidden rounded px-2 py-0.5 text-xs font-light transition-all duration-75 md:inline-block",
              {
                "bg-primary/10 text-primary-foreground group-hover:bg-primary/20":
                  variant === "default",
                "bg-secondary text-secondary-foreground group-hover:bg-secondary/80":
                  variant === "secondary",
                "bg-muted text-muted-foreground group-hover:bg-muted/80":
                  variant === "outline",
                "bg-destructive/10 text-destructive group-hover:bg-destructive/20":
                  variant === "destructive",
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
    </>,
  );

  if (tooltip && !props.disabled) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <button {...sharedProps} aria-label={tooltipAriaLabel}>
            {content}
          </button>
        </TooltipTrigger>
        <TooltipContent
          shortcut={shortcut}
          {...(tooltipSide ? { side: tooltipSide } : {})}
        >
          <p>{tooltip}</p>
        </TooltipContent>
      </Tooltip>
    );
  }

  return <button {...sharedProps}>{content}</button>;
}

Button.displayName = "Button";

export { Button };
export type { ButtonProps };
