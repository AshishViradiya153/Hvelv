import { z } from "zod";

import { organizationIdSchema } from "@hvelv/shared/lib/ids";

export const organizationScopeSchema = z.object({
  organizationId: organizationIdSchema,
});

export const jobIdSchema = z.object({
  organizationId: organizationIdSchema,
  jobId: z.string().min(1),
});
