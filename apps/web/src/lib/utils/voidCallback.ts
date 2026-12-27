/** Adapt a promise-returning handler to a void-returning callback (events, props). */
export function voidCallback<Args extends unknown[]>(
  handler: (...args: Args) => unknown,
): (...args: Args) => void {
  return (...args) => {
    void handler(...args);
  };
}
