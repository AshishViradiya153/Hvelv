"use client";

import * as React from "react";

import { cn } from "../lib/utils";
import { Button, type ButtonProps } from "./button";
import { Input } from "./input";
import { Textarea } from "./textarea";

function InputGroup({ className, ref, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      ref={ref}
      className={cn(
        "border-input bg-background flex items-center gap-0 rounded-md border shadow-xs",
        className,
      )}
      {...props}
    />
  );
}
InputGroup.displayName = "InputGroup";

function InputGroupInput({
  className,
  ref,
  ...props
}: React.ComponentProps<typeof Input>) {
  return (
    <Input
      ref={ref}
      className={cn(
        "min-w-0 flex-1 border-0 shadow-none focus-visible:ring-0 focus-visible:ring-offset-0",
        className,
      )}
      {...props}
    />
  );
}
InputGroupInput.displayName = "InputGroupInput";

function InputGroupTextarea({
  className,
  ref,
  ...props
}: React.ComponentProps<typeof Textarea>) {
  return (
    <Textarea
      ref={ref}
      className={cn(
        "resize-none border-0 shadow-none focus-visible:ring-0 focus-visible:ring-offset-0",
        className,
      )}
      {...props}
    />
  );
}
InputGroupTextarea.displayName = "InputGroupTextarea";

interface InputGroupAddonProps extends React.ComponentProps<"div"> {
  readonly align?:
    "inline-start" | "inline-end" | "block-start" | "block-end" | undefined;
}

function InputGroupAddon({
  className,
  align = "inline-start",
  ref,
  ...props
}: InputGroupAddonProps) {
  return (
    <div
      ref={ref}
      className={cn(
        "text-muted-foreground flex shrink-0 items-center gap-1 px-3 text-sm",
        align === "inline-end" && "ml-auto",
        align === "block-start" && "w-full border-b pb-2",
        align === "block-end" && "w-full border-t pt-2",
        className,
      )}
      {...props}
    />
  );
}
InputGroupAddon.displayName = "InputGroupAddon";

function InputGroupText({
  className,
  ref,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      ref={ref}
      className={cn("text-muted-foreground text-sm", className)}
      {...props}
    />
  );
}
InputGroupText.displayName = "InputGroupText";

function InputGroupButton({ className, ref, ...props }: ButtonProps) {
  return (
    <Button
      ref={ref}
      className={cn("h-auto border-0 shadow-none", className)}
      {...props}
    />
  );
}
InputGroupButton.displayName = "InputGroupButton";

export {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupText,
  InputGroupTextarea,
};
