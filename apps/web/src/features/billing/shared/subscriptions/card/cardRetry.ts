export function isTransientCardError(code: string | undefined): boolean {
  return code === "trial_not_ready";
}
