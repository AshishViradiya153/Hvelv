/** One notification inbox: the cap is enforced per (org, user) pair. */
export type NotificationOwnerKey = {
  organizationId: string;
  userId: string;
};

/** The oldest row an owner may keep; everything strictly older is trimmed. */
export type NotificationTrimBoundary = {
  createdAt: Date;
  id: string;
};

/** IO the trim sweep needs. */
type NotificationTrimIo = {
  /** Owners currently over the cap. */
  listOverCapOwners: () => Promise<NotificationOwnerKey[]>;
  /** The (cap + 1)-th newest row, or null when the owner dropped back under. */
  findCapBoundary: (
    owner: NotificationOwnerKey,
  ) => Promise<NotificationTrimBoundary | null>;
  /** Deletes up to `limit` rows strictly older than the boundary. */
  deleteOlderThan: (
    owner: NotificationOwnerKey,
    boundary: NotificationTrimBoundary,
    limit: number,
  ) => Promise<number>;
  /** False once the sweep is out of its time budget. */
  withinBudget: () => boolean;
};

/** Seeks each over-cap owner's cap boundary once, then deletes below it in
 *  batches: total work is O(rows deleted), not O(rows re-ranked per batch). */
export async function trimNotifications(
  io: NotificationTrimIo,
  opts: { batchSize: number },
): Promise<number> {
  let trimmed = 0;
  for (const owner of await io.listOverCapOwners()) {
    const boundary = await io.findCapBoundary(owner);
    if (!boundary) continue;
    for (;;) {
      if (!io.withinBudget()) return trimmed;
      const removed = await io.deleteOlderThan(owner, boundary, opts.batchSize);
      trimmed += removed;
      if (removed < opts.batchSize) break;
    }
  }
  return trimmed;
}
