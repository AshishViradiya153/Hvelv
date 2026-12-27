export type ViewerQAState = "loading" | "published" | "ask" | "none";

export function resolveViewerQAState({
  isCheckingQA,
  hasPublishedQA,
  enableQA,
  isPreview,
}: {
  isCheckingQA?: boolean | undefined;
  hasPublishedQA?: boolean | undefined;
  enableQA?: boolean | undefined;
  isPreview?: boolean | undefined;
}): ViewerQAState {
  if (isCheckingQA) return "loading";
  if (hasPublishedQA) return "published";
  if (enableQA && !isPreview) return "ask";
  return "none";
}
