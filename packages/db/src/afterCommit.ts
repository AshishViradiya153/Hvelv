import { AsyncLocalStorage } from "node:async_hooks";

type Effect = () => void | Promise<void>;

type Scope = {
  pending: Effect[];
  closed: boolean;
  parent?: { scope: Scope; start: number };
};

const scope = new AsyncLocalStorage<Scope>();

/** Escape a transaction's after-commit scope for work that must survive rollback. */
export function runDetachedFromAfterCommit<T>(fn: () => T): T {
  return scope.exit(fn);
}

export function afterCommit(effect: Effect): void {
  const current = scope.getStore();
  if (!current) {
    void runSafely(effect);
    return;
  }
  if (current.closed) {
    if (current.parent && !current.parent.scope.closed) {
      current.parent.scope.pending.push(effect);
    } else {
      void runSafely(effect);
    }
    return;
  }
  current.pending.push(effect);
}

async function runSafely(effect: Effect): Promise<void> {
  try {
    await effect();
  } catch (error) {
    console.error("[afterCommit] deferred effect failed", error);
  }
}

/** Nested transactions get their own scope: effects splice into the parent at entry, flushing at
 * the OUTER commit and dropping on nested rollback. */
export async function runWithAfterCommit<T>(run: () => Promise<T>): Promise<T> {
  const parent = scope.getStore();
  const current: Scope =
    parent && !parent.closed
      ? {
          pending: [],
          closed: false,
          parent: { scope: parent, start: parent.pending.length },
        }
      : { pending: [], closed: false };

  let committed = false;
  try {
    const result = await scope.run(current, run);
    committed = true;
    return result;
  } finally {
    current.closed = true;
    if (committed) {
      if (current.parent) {
        const { scope: parentScope, start } = current.parent;
        if (!parentScope.closed) {
          parentScope.pending.splice(start, 0, ...current.pending);
        } else {
          // Parent already committed: a late effect must still run, otherwise
          // the work is silently lost after a successful write.
          for (const effect of current.pending) await runSafely(effect);
        }
      } else {
        for (const effect of current.pending) await runSafely(effect);
      }
    }
  }
}
