"use client";

import { stripViewAuthParams } from "@/features/sharing";

export type CompleteViewAccessOptions<T> = {
  setViewData: (data: T) => void;
  data: T;
  cleanUrl?: boolean | undefined;
};

export function completeViewAccess<T>(
  opts: CompleteViewAccessOptions<T>,
): void {
  opts.setViewData(opts.data);
  if (opts.cleanUrl) {
    stripViewAuthParams();
  }
}
