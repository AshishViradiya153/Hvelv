import "server-only";

import { and, db, eq, isNull } from "@hvelv/db";
import { View } from "@hvelv/db/schema";

export function markViewDownloaded(viewId: string): Promise<void> {
  if (!viewId) return Promise.resolve();
  return db
    .update(View)
    .set({ downloadedAt: new Date() })
    .where(and(eq(View.id, viewId), isNull(View.downloadedAt)))
    .then(
      () => undefined,
      (error: unknown) => {
        console.error("Error updating view downloadedAt:", error);
      },
    );
}
