"use client";

import * as React from "react";

export function useCloseWhenDisabled(
  disabled: boolean,
  setOpen: React.Dispatch<React.SetStateAction<boolean>>,
) {
  const [prevDisabled, setPrevDisabled] = React.useState(disabled);
  if (disabled !== prevDisabled) {
    setPrevDisabled(disabled);
    if (disabled) setOpen(false);
  }
}
