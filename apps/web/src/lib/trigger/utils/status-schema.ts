import { z } from "zod";

/** zod-only so client components can import it; server wrappers live in `./status`. */

const progressStatus = z.object({
  progress: z.number(),
  text: z.string(),
});

const progressMeta = z.object({
  status: progressStatus,
});

export type ProgressStatus = z.infer<typeof progressStatus>;

export function parseStatus(data: unknown): ProgressStatus {
  return progressMeta.parse(data).status;
}
