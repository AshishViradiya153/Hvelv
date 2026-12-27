/** Client-safe: imported by browser tracking and server schema, so no server-only imports. */
export const VIDEO_EVENT_TYPES = [
  "loaded",
  "played", // Fired both on the play press and on actual playback
  "seeked",

  "rate_changed",

  "volume_up",
  "volume_down",
  "muted",
  "unmuted",

  "focus",
  "blur",
  "enterfullscreen",
  "exitfullscreen",
] as const;
