import { z } from "zod";

import { MEMBER_ROLES, type MemberRole } from "@hvelv/db/enums";

export { MEMBER_ROLES };

export interface OrganizationMemberRecord {
  id: string;
  userId: string;
  role: MemberRole;
  createdAt: string;
  user: {
    id: string;
    name: string | null;
    email: string;
    image: string | null;
  };
}

export const organizationMemberRecordSchema = z.looseObject({
  id: z.string(),
  userId: z.string(),
  role: z.enum(MEMBER_ROLES),
  createdAt: z.string(),
  user: z.looseObject({
    id: z.string(),
    name: z.string().nullable(),
    email: z.string(),
    image: z.string().nullable(),
  }),
});

export type Member = Omit<OrganizationMemberRecord, "createdAt"> & {
  createdAt: Date;
};

export function memberLabel(user: {
  name: string | null;
  email: string;
}): string {
  return user.name?.trim() || user.email;
}

export function toMemberWithDate(row: OrganizationMemberRecord) {
  return {
    ...row,
    createdAt: new Date(row.createdAt),
  };
}
