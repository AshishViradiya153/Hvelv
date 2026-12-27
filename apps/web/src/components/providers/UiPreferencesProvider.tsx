"use client";

import * as React from "react";

import {
  DEFAULT_UI_PREFERENCES,
  type UiPreferences,
} from "@/lib/user-preferences/uiPreferences";

const UiPreferencesContext = React.createContext<UiPreferences | null>(null);

export function UiPreferencesProvider({
  value,
  children,
}: {
  value: UiPreferences;
  children: React.ReactNode;
}) {
  return (
    <UiPreferencesContext.Provider value={value}>
      {children}
    </UiPreferencesContext.Provider>
  );
}

export function useUiPreferences(): UiPreferences {
  return React.useContext(UiPreferencesContext) ?? DEFAULT_UI_PREFERENCES;
}
