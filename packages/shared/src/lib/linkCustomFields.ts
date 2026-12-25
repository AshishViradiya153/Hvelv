/** Field types accepted by both link forms and the server write schemas. */
export const CUSTOM_FIELD_TYPES = [
  "SHORT_TEXT",
  "LONG_TEXT",
  "NUMBER",
  "PHONE_NUMBER",
  "URL",
  "CHECKBOX",
  "SELECT",
  "MULTI_SELECT",
] as const;

/** Shared cap for links and presets. */
export const MAX_LINK_CUSTOM_FIELDS = 3;
