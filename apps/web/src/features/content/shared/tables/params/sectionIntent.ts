type RenameListener = (sectionId: string) => void;

let pendingSectionRenameId: string | null = null;
const renameListeners = new Set<RenameListener>();

export function requestSectionRename(sectionId: string): void {
  pendingSectionRenameId = sectionId;
  for (const listener of renameListeners) listener(sectionId);
}

export function peekPendingSectionRename(): string | null {
  return pendingSectionRenameId;
}

export function clearPendingSectionRename(sectionId?: string): void {
  if (sectionId && pendingSectionRenameId !== sectionId) return;
  pendingSectionRenameId = null;
}

export function subscribeSectionRename(listener: RenameListener): () => void {
  renameListeners.add(listener);
  return () => {
    renameListeners.delete(listener);
  };
}

type InsertIntent = { intoSectionId: string } | null;

let insertIntent: InsertIntent = null;

/** Next upload lands in this section group. */
export function setSectionInsertIntent(intent: InsertIntent): void {
  insertIntent = intent;
}

export function takeSectionInsertIntent(): InsertIntent {
  const current = insertIntent;
  insertIntent = null;
  return current;
}
