"use client";

import { updateUiPreferences } from "@/lib/actions/userPrefs";
import type { UiPreferencesPatch } from "@/lib/user-preferences/uiPreferences";

let pending: Promise<unknown> = Promise.resolve();

export function persistUiPreferences(patch: UiPreferencesPatch): void {
  pending = pending
    .then(() => updateUiPreferences(patch))
    .catch(() => undefined);
}
