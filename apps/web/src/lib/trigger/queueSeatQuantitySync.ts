import { tasks } from "@trigger.dev/sdk/v3";

import { assertRetried } from "@/lib/utils/retry";

export async function queueSeatQuantitySync(
  organizationId: string,
  delay = "6h",
): Promise<void> {
  await assertRetried(
    async () => {
      const windowBucket = Math.floor(Date.now() / (6 * 60 * 60 * 1000));
      await tasks.trigger(
        "seat-quantity-sync",
        { organizationId },
        {
          delay,
          idempotencyKey: `seat-sync:${organizationId}:${windowBucket}`,
        },
      );
    },
    {
      label: "trigger.queueSeatQuantitySync",
      context: { organizationId },
    },
  );
}
