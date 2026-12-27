import type {
  DataroomPreviewDocument,
  DataroomPreviewFolder,
  DataroomPreviewSection,
} from "@/features/datarooms/server/types";
import { compareViewerItem } from "@/features/datarooms/shared/ordering/manualSort.ts";

export type ViewerSectionGroup = {
  section: DataroomPreviewSection | null;
  folders: DataroomPreviewFolder[];
  documents: DataroomPreviewDocument[];
};

type OrderedEntry =
  | { kind: "section"; item: DataroomPreviewSection }
  | { kind: "folder"; item: DataroomPreviewFolder }
  | { kind: "document"; item: DataroomPreviewDocument };

function sameParent(
  parentId: string | null,
  itemParentId: string | null,
): boolean {
  if (parentId == null) return itemParentId == null;
  return itemParentId === parentId;
}

export function groupViewerContentBySection(opts: {
  parentId: string | null;
  sections: readonly DataroomPreviewSection[];
  folders: readonly DataroomPreviewFolder[];
  documents: readonly DataroomPreviewDocument[];
}): ViewerSectionGroup[] {
  const entries: OrderedEntry[] = [
    ...opts.sections
      .filter((s) => sameParent(opts.parentId, s.parentId))
      .map((item) => ({ kind: "section" as const, item })),
    ...opts.folders
      .filter((f) => sameParent(opts.parentId, f.parentId))
      .map((item) => ({ kind: "folder" as const, item })),
    ...opts.documents
      .filter((d) => sameParent(opts.parentId, d.parentId))
      .map((item) => ({ kind: "document" as const, item })),
  ].toSorted((a, b) => compareViewerItem(a.item, b.item));

  const groups: ViewerSectionGroup[] = [];
  let current: ViewerSectionGroup = {
    section: null,
    folders: [],
    documents: [],
  };

  const pushCurrent = () => {
    if (current.section || current.folders.length || current.documents.length) {
      groups.push(current);
    }
  };

  for (const entry of entries) {
    if (entry.kind === "section") {
      pushCurrent();
      current = { section: entry.item, folders: [], documents: [] };
      continue;
    }
    if (entry.kind === "folder") {
      current.folders.push(entry.item);
      continue;
    }
    current.documents.push(entry.item);
  }
  pushCurrent();

  return groups;
}

export type FolderSectionGroup<
  TFolder extends {
    id: string;
    parentId: string | null;
    position?: string | null | undefined;
    name: string;
  },
  TSection extends {
    id: string;
    parentId: string | null;
    position?: string | null | undefined;
    name: string;
  },
> = {
  section: TSection | null;
  folders: TFolder[];
};

export function groupFoldersBySection<
  TFolder extends {
    id: string;
    parentId: string | null;
    position?: string | null | undefined;
    name: string;
  },
  TSection extends {
    id: string;
    parentId: string | null;
    position?: string | null | undefined;
    name: string;
  },
>(opts: {
  parentId: string | null;
  sections: readonly TSection[];
  folders: readonly TFolder[];
}): FolderSectionGroup<TFolder, TSection>[] {
  type Entry =
    { kind: "section"; item: TSection } | { kind: "folder"; item: TFolder };

  const entries: Entry[] = [
    ...opts.sections
      .filter((s) => sameParent(opts.parentId, s.parentId))
      .map((item) => ({ kind: "section" as const, item })),
    ...opts.folders
      .filter((f) => sameParent(opts.parentId, f.parentId))
      .map((item) => ({ kind: "folder" as const, item })),
  ].toSorted((a, b) => compareViewerItem(a.item, b.item));

  const groups: FolderSectionGroup<TFolder, TSection>[] = [];
  let current: FolderSectionGroup<TFolder, TSection> = {
    section: null,
    folders: [],
  };

  const pushCurrent = () => {
    if (current.section || current.folders.length) {
      groups.push(current);
    }
  };

  for (const entry of entries) {
    if (entry.kind === "section") {
      pushCurrent();
      current = { section: entry.item, folders: [] };
      continue;
    }
    current.folders.push(entry.item);
  }
  pushCurrent();

  return groups;
}
