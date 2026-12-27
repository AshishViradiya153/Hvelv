export function finishCardError(error: unknown): {
  code: string;
  error: string;
} {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String(error.code)
      : "";
  const message =
    typeof error === "object" && error !== null && "message" in error
      ? String(error.message)
      : "";
  const surface =
    code === "trial_not_ready" ||
    code === "bad_request" ||
    code === "forbidden";
  return {
    code,
    error: surface ? message : "Could not start trial. Please try again.",
  };
}
