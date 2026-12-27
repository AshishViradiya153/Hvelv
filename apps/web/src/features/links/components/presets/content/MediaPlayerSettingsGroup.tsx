"use client";

import { memo, type JSX } from "react";
import { useLingui } from "@lingui/react/macro";
import { useFormContext } from "react-hook-form";

import { FormGroup } from "@/components/common/forms/FormGroup";
import { ToggleField } from "@/components/common/forms/ToggleField";
import type { LinkSettingsValues } from "@/features/links/components/schemas/linkSettingsSchema";

interface MediaPlayerSettingsProps {
  disabled?: boolean | undefined;
  hideTitle?: boolean | undefined;
  collapsible?: boolean | undefined;
}

export const MediaPlayerSettingsGroup = memo(function MediaPlayerSettingsGroup({
  disabled = false,
  hideTitle = false,
  collapsible = true,
}: MediaPlayerSettingsProps) {
  const { control } = useFormContext<LinkSettingsValues>();
  const { t } = useLingui();

  return (
    <FormGroup
      title={t`Media Player Settings`}
      description={t`Configure playback behavior for video and audio files`}
      hideTitle={hideTitle}
      collapsible={collapsible}
    >
      <ToggleField
        control={control}
        name={"pauseWhenMuted"}
        label={t`Pause when muted`}
        description={t`Automatically pause playback when the media is muted`}
        disabled={disabled}
      />
      <ToggleField
        control={control}
        name={"disablePlaybackSpeedChange"}
        label={t`Turn off playback speed change`}
        description={t`Disable the ability to change playback speed`}
        disabled={disabled}
      />
      <ToggleField
        control={control}
        name={"disableFastForward"}
        label={t`Turn off fast forward`}
        description={t`Disable fast forward controls and keyboard shortcuts`}
        disabled={disabled}
      />
    </FormGroup>
  );
}) as (props: MediaPlayerSettingsProps) => JSX.Element;
