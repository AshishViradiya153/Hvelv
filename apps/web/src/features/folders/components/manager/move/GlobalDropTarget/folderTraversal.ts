import { isSystemFile } from "@/lib/utils/file/filterSystemFiles";
import { isMacAppBundle } from "@/lib/utils/upload/appBundle";
import { MAX_FILES_BATCH } from "@/lib/utils/upload/uppyLimits";

export interface FileWithRelativePath extends File {
  relativePath?: string | undefined;
}

type TraversalBudget = { remaining: number };

function isFileEntry(entry: FileSystemEntry): entry is FileSystemFileEntry {
  return (
    "file" in entry && typeof (entry as FileSystemFileEntry).file === "function"
  );
}

function isDirectoryEntry(
  entry: FileSystemEntry,
): entry is FileSystemDirectoryEntry {
  return (
    "createReader" in entry &&
    typeof (entry as FileSystemDirectoryEntry).createReader === "function"
  );
}

async function readDirectoryEntries(
  entry: FileSystemDirectoryEntry,
): Promise<FileSystemEntry[]> {
  const reader = entry.createReader();
  const all: FileSystemEntry[] = [];
  let batch: FileSystemEntry[];
  do {
    batch = await new Promise<FileSystemEntry[]>((resolve, reject) => {
      reader.readEntries(resolve, reject);
    });
    all.push(...batch);
  } while (batch.length > 0);
  return all;
}

async function fileFromEntry(entry: FileSystemFileEntry): Promise<File> {
  return new Promise((resolve, reject) => {
    entry.file(resolve, reject);
  });
}

/** Depth-first, bounded by the upload batch cap; a failed filesystem read
 *  rejects instead of leaving the drop pending forever. */
export async function traverseFolder(
  entry: FileSystemEntry,
  basePath: string = "",
  onSkipBundle?: (name: string) => void,
  budget: TraversalBudget = { remaining: MAX_FILES_BATCH },
): Promise<FileWithRelativePath[]> {
  if (budget.remaining <= 0) return [];
  if (isSystemFile(entry.name)) return [];
  if (entry.isDirectory && isMacAppBundle(entry.name)) {
    onSkipBundle?.(entry.name);
    return [];
  }

  if (isFileEntry(entry)) {
    // Reserve before the async read so parallel branches cannot overshoot.
    budget.remaining -= 1;
    const file = await fileFromEntry(entry);
    const relativePath = basePath ? `${basePath}/${file.name}` : file.name;
    (file as FileWithRelativePath).relativePath = relativePath;
    return [file];
  }

  if (!isDirectoryEntry(entry)) return [];

  const newBasePath = basePath ? `${basePath}/${entry.name}` : entry.name;
  const allEntries = await readDirectoryEntries(entry);

  const files: FileWithRelativePath[] = [];
  for (const subEntry of allEntries) {
    if (budget.remaining <= 0) break;
    files.push(
      ...(await traverseFolder(subEntry, newBasePath, onSkipBundle, budget)),
    );
  }
  return files;
}
