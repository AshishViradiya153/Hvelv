/** Resolves to `fallback` when `promise` is slower than `ms`; never rejects on timeout. */
export async function withTimeout<T, F>(
  promise: Promise<T>,
  fallback: F,
  ms: number,
): Promise<T | F> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<F>((resolve) => {
    timer = setTimeout(() => resolve(fallback), ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
