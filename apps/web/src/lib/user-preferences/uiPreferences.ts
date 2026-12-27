import { z } from "zod";

export const UI_PREFERENCES_COOKIE = "hvelv-ui-prefs";

export const uiPreferencesSchema = z.object({
  version: z.literal(1),
  theme: z.enum(["light", "dark", "system"]),
  sidebarBehavior: z.enum(["expanded", "collapsed", "expand-on-hover"]),
});

export type UiPreferences = z.infer<typeof uiPreferencesSchema>;

export const DEFAULT_UI_PREFERENCES: UiPreferences = {
  version: 1,
  theme: "system",
  sidebarBehavior: "expanded",
};

export const uiPreferencesPatchSchema = uiPreferencesSchema
  .partial()
  .omit({ version: true });

export type UiPreferencesPatch = z.infer<typeof uiPreferencesPatchSchema>;
