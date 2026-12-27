/** Ids deleted locally while their create was in flight, so the confirming sync deletes the server
 * row instead of resurrecting it. Shared by every pending-create catalog. */
export class PendingCreateRegistry {
  private readonly abandonedIds = new Set<string>();

  abandon(pendingId: string): void {
    this.abandonedIds.add(pendingId);
  }

  /** Consume the mark: true exactly once per abandoned id. */
  takeAbandoned(pendingId: string): boolean {
    if (!this.abandonedIds.has(pendingId)) return false;
    this.abandonedIds.delete(pendingId);
    return true;
  }
}
