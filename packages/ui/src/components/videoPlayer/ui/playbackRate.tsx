"use client";

import * as React from "react";
import { Select as SelectPrimitive } from "radix-ui";

import {
  SelectGroup as SelectGroupPrimitive,
  SelectItem,
  SelectTrigger as SelectTriggerPrimitive,
  SelectValue,
} from "../../select";
import { usePlaybackRate } from "../hooks/usePlaybackRate";
import { useMediaStore } from "./mediaProvider";

interface SelectRootProps extends Omit<
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Root>,
  "onValueChange" | "value"
> {
  readonly onValueChange?: ((value: string) => void) | undefined;
  readonly value?: string | undefined;
}

export function SelectRoot(props: SelectRootProps) {
  const { onValueChange, value, ...rest } = props;
  const playbackRate = useMediaStore((state) => state.playbackRate);
  const { setPlaybackRate } = usePlaybackRate();

  return (
    <SelectPrimitive.Root
      onValueChange={
        onValueChange ?? ((next: string) => setPlaybackRate(Number(next)))
      }
      value={value ?? playbackRate.toString()}
      {...rest}
    />
  );
}

SelectRoot.displayName = "PlaybackRateSelectRoot";

export function PlaybackRateSelectTrigger({
  ref,
  ...props
}: React.ComponentProps<typeof SelectTriggerPrimitive>) {
  const playbackRate = useMediaStore((state) => state.playbackRate);

  return (
    <SelectTriggerPrimitive ref={ref} {...props}>
      <SelectValue placeholder={`${playbackRate}x`}>
        {playbackRate}x
      </SelectValue>
    </SelectTriggerPrimitive>
  );
}

PlaybackRateSelectTrigger.displayName = "PlaybackRateSelectTrigger";

interface PlaybackRateProps extends React.ComponentProps<
  typeof SelectGroupPrimitive
> {
  readonly suffix?: string | undefined;
}

export function PlaybackRateSelectGroup({ ref, ...props }: PlaybackRateProps) {
  const playbackRates = useMediaStore((state) => state.playbackRates);
  const { suffix = "x" } = props;

  return (
    <SelectGroupPrimitive ref={ref} {...props}>
      {playbackRates.map((rate) => (
        <SelectItem key={rate} value={rate.toString()}>
          {rate}
          {suffix && <span className="text-xs">{suffix}</span>}
        </SelectItem>
      ))}
    </SelectGroupPrimitive>
  );
}

PlaybackRateSelectGroup.displayName = "PlaybackRateSelectGroup";
