import "server-only";

import { z } from "zod";

import type { NewContentPolicy } from "@hvelv/db/enums";

export type { DataroomNewContentPolicy } from "@/features/datarooms/shared/rooms/newContentPolicyTypes";

const DATAROOM_CONTENT_POLICIES = [
  "EXCLUDE",
  "AUTO_INCLUDE",
  "APPROVE_EACH",
] as const satisfies readonly NewContentPolicy[];

export const roomNewContentPolicyEnum = z.enum(DATAROOM_CONTENT_POLICIES);

const newContentFormValues = [
  "inherit",
  ...DATAROOM_CONTENT_POLICIES,
] as const satisfies readonly ("inherit" | NewContentPolicy)[];

export const newContentFormEnum = z.enum(newContentFormValues);
