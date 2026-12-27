/** Normalize an unknown rejection reason into an Error (original kept as cause). */
export function toError(reason: unknown): Error {
  if (reason instanceof Error) return reason;
  return new Error(
    typeof reason === "string" ? reason : "Non-Error rejection",
    { cause: reason },
  );
}
