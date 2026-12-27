export type BellView = "feed" | "prefs";

export function bellCenterFlags(open: boolean, view: BellView) {
  return {
    enabled: open && view === "feed",
    unreadEnabled: true,
  };
}
