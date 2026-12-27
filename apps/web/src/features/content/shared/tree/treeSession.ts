import type { TreeFolder } from "@/features/content/server";
import type { FolderTreeNode } from "@/features/content/shared/tree/folderNode.ts";
import { createLruCache } from "@/lib/lru";

/** Remount-surviving cache, not a source of truth: a folder write drops it. */
export type FolderTreeSession = {
  nodes: Map<string, FolderTreeNode>;
  lazyChildrenCache: Map<string, TreeFolder[]>;
  createdAtMs: number;
};

/** It remembers the sidebar's shape, not the truth about a folder. */
const SESSION_TTL_MS = 30 * 60 * 1000;
/** Sliding renewal must not keep an always-open tree stale forever. */
const MAX_SESSION_AGE_MS = 2 * 60 * 60 * 1000;

const MAX_SESSIONS = 24;

const sessions = createLruCache<FolderTreeSession>({ max: MAX_SESSIONS });

export function getFolderTreeSession(scopeKey: string): FolderTreeSession {
  const existing = sessions.get(scopeKey);
  if (existing && Date.now() - existing.createdAtMs < MAX_SESSION_AGE_MS) {
    // Touching the session restarts its sliding window, up to the hard cap.
    sessions.set(scopeKey, existing, { ttlMs: SESSION_TTL_MS });
    return existing;
  }

  const session: FolderTreeSession = {
    nodes: new Map(),
    lazyChildrenCache: new Map(),
    createdAtMs: Date.now(),
  };
  sessions.set(scopeKey, session, { ttlMs: SESSION_TTL_MS });

  return session;
}

type TreeInvalidationListener = () => void;

const invalidationListeners = new Set<TreeInvalidationListener>();
let notifyTimer: ReturnType<typeof setTimeout> | null = null;

/** Notify live trees (coalesced) so bulk invalidation does not leave stale rows. */
export function subscribeTreeInvalidation(
  listener: TreeInvalidationListener,
): () => void {
  invalidationListeners.add(listener);
  return () => {
    invalidationListeners.delete(listener);
  };
}

/** Names, parents and children are all a guess about the server's state. */
export function invalidateTreeSessions(): void {
  sessions.clear();
  // A bulk op calls this once per item; coalesce the burst into one refresh.
  if (notifyTimer !== null) return;
  notifyTimer = setTimeout(() => {
    notifyTimer = null;
    for (const listener of invalidationListeners) listener();
  }, 100);
}
