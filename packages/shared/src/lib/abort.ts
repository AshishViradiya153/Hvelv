/** Cross-realm safe AbortError predicate. */
export function isAbortError(error: unknown): boolean {
  if (error instanceof DOMException || error instanceof Error) {
    if (error.name === "AbortError") return true;
  }
  if (typeof error !== "object" || error === null) return false;
  return (error as { name?: unknown }).name === "AbortError";
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
