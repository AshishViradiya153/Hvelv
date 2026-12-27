const APP_BUNDLE_SUFFIX_RE = /\.(?:app|bundle|framework|plugin)$/i;

export function isMacAppBundle(name: string): boolean {
  return APP_BUNDLE_SUFFIX_RE.test(name);
}

type DataTransferItemWithEntry = DataTransferItem & {
  getAsEntry?: (() => FileSystemEntry | null) | undefined;
  webkitGetAsEntry?: (() => FileSystemEntry | null) | undefined;
};

export function collectAppBundles(dataTransfer: DataTransfer | null): string[] {
  if (!dataTransfer?.items) return [];
  const names: string[] = [];
  for (let i = 0; i < dataTransfer.items.length; i++) {
    const item = dataTransfer.items[i] as DataTransferItemWithEntry;
    const entry =
      typeof item.getAsEntry === "function"
        ? item.getAsEntry()
        : typeof item.webkitGetAsEntry === "function"
          ? item.webkitGetAsEntry()
          : null;
    if (entry?.isDirectory && isMacAppBundle(entry.name)) {
      names.push(entry.name);
    }
  }
  return names;
}
