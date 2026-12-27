/** Registration lets identity reset drop per-org entries without lib importing features. */
interface EvictableCatalog {
  evictAll(): void;
}

const catalogs = new Set<EvictableCatalog>();

export function registerCatalogStore(store: EvictableCatalog): void {
  catalogs.add(store);
}

/** Drop every registered catalog's in-memory entries. */
export function evictAllCatalogs(): void {
  for (const store of catalogs) store.evictAll();
}

export type CatalogMutation<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; cancelled?: boolean | undefined };

export async function guardCatalogSync<T>(
  sync: Promise<CatalogMutation<T>>,
  fallback: string,
): Promise<CatalogMutation<T>> {
  try {
    return await sync;
  } catch (error) {
    return catalogFail(
      error instanceof Error ? error.message : String(error),
      fallback,
    );
  }
}

export function catalogFail(
  error: string | undefined,
  fallback: string,
  cancelled = false,
): CatalogMutation<never> {
  return { ok: false, error: error || fallback, cancelled };
}
