import { analyticsProofFor } from "@/lib/tracking/analyticsProofStore";

export function trackRoomDocClick({
  linkId,
  viewId,
  documentId,
  isPreview,
}: {
  linkId: string;
  viewId?: string | null | undefined;
  isPreview?: boolean | undefined;
  documentId: string;
}): void {
  if (isPreview || !viewId || !linkId) {
    return;
  }
  import("@/lib/actions/analytics")
    .then(({ recordRoomDocClick }) => {
      recordRoomDocClick({
        // Stable per click call: action retries re-emit the same audit id
        // and Tinybird dedupes by id instead of double-counting the view.
        eventId: crypto.randomUUID(),
        linkId,
        viewId: viewId || null,
        documentId,
        isPreview: false,
        proof: analyticsProofFor(viewId),
      }).catch((error: unknown) => {
        console.warn("Failed to track document click:", error);
      });
    })
    .catch((error: unknown) => {
      console.warn("Failed to load tracking action:", error);
    });
}
