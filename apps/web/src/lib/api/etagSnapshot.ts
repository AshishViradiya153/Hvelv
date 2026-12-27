import { ifNoneMatchSatisfied } from "@/lib/storage/httpEtag";

/** Handler → gateway only; folded into the ETag (If-Match token) and never sent. */
export const ROW_VERSION_HEADER = "x-hvelv-row-version";

/** Version-guarded catalog snapshot: version-before must equal version-after
 *  the rows, else a concurrent mutation hides behind the newer ETag. */
export type EtagSnapshot<T, V> =
  | { notModified: true; etag: string }
  | { notModified: false; rows: T; etag: string; version: V };

export async function etagSnapshot<T, V>(args: {
  ifNoneMatch: string | null;
  readVersion: () => Promise<V>;
  buildEtag: (version: V) => string;
  fetchRows: () => Promise<T>;
}): Promise<EtagSnapshot<T, V>> {
  let fetchVersion = await args.readVersion();
  const etag = args.buildEtag(fetchVersion);
  if (ifNoneMatchSatisfied(args.ifNoneMatch, etag)) {
    return { notModified: true, etag };
  }
  let rows = await args.fetchRows();
  let freshVersion = await args.readVersion();
  for (
    let attempt = 0;
    attempt < 3 &&
    args.buildEtag(freshVersion) !== args.buildEtag(fetchVersion);
    attempt++
  ) {
    fetchVersion = freshVersion;
    rows = await args.fetchRows();
    freshVersion = await args.readVersion();
  }
  const consistentVersion =
    freshVersion === fetchVersion ? freshVersion : fetchVersion;
  return {
    notModified: false,
    rows,
    etag: args.buildEtag(consistentVersion),
    version: consistentVersion,
  };
}
