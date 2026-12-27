export type PausedDeliveryRow = { deliveryId: string };

/** Select → flip → trigger loop shared by webhook re-enable. Repeats until a
 *  page is empty/short or a flip claims nothing, so every flipped row is
 *  triggered and the loop cannot spin on unchanged state. */
export async function drainPausedDeliveries<
  Row extends PausedDeliveryRow,
>(deps: {
  batchSize: number;
  select: () => Promise<Row[]>;
  flip: (deliveryIds: string[]) => Promise<string[]>;
  trigger: (rows: Row[]) => Promise<void>;
}): Promise<number> {
  let unpaused = 0;
  for (;;) {
    const rows = await deps.select();
    if (rows.length === 0) break;

    const flippedIds = new Set(
      await deps.flip(rows.map((row) => row.deliveryId)),
    );
    if (flippedIds.size === 0) break;
    const claimed = rows.filter((row) => flippedIds.has(row.deliveryId));
    await deps.trigger(claimed);
    unpaused += claimed.length;
    // A short page was the tail; a full one may have more behind it.
    if (rows.length < deps.batchSize) break;
  }
  return unpaused;
}
