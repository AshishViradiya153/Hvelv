import { z } from "zod";

export interface MemberOption {
  id: string;
  name: string | null;
  email: string;
}

export interface MemberOptions {
  members: MemberOption[];
  truncated?: boolean | undefined;
}

export const memberOptionSchema = z.looseObject({
  id: z.string(),
  name: z.string().nullable(),
  email: z.string(),
});

export const memberOptionsSchema = z.looseObject({
  members: z.array(memberOptionSchema),
  truncated: z.boolean().optional(),
});
