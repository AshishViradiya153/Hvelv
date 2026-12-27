export const NUQS_OPTIONS = {
  shallow: false,
  history: "replace" as const,
  clearOnDefault: true,
} as const;

export type NuqsUpdate = Promise<URLSearchParams>;

export function flushNuqsUpdates(...updates: NuqsUpdate[]): void {
  void Promise.all(updates).catch((error: unknown) => {
    console.error("[nuqs] update failed:", error);
  });
}
