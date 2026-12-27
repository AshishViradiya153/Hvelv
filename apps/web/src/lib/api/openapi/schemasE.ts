import "server-only";

import { z } from "zod";

import { dataEnvelope } from "./schemasA";
import { offsetPageQueryFields } from "./schemasB";
import { organizationMemberSchema } from "./schemasD";

export const membersListResponseSchema = dataEnvelope(
  z.object({
    members: z.array(organizationMemberSchema),
    total: z.number().int(),
    pageCount: z.number().int(),
    servedPage: z.number().int(),
  }),
);

export const memberOptionsResponseSchema = dataEnvelope(
  z.object({
    members: z.array(
      z.object({
        id: z.string(),
        name: z.string().nullable(),
        email: z.string(),
      }),
    ),
    truncated: z.boolean().optional(),
  }),
);

export const memberOptionsQuerySchema = z.object({
  search: z.string().optional(),
  dataRoomId: z
    .uuid()
    .optional()
    .describe("Scope options to members of a dataroom."),
  includeIds: z
    .string()
    .optional()
    .describe("Comma-separated member ids to always include."),
  all: z.enum(["1", "0"]).optional(),
});

export const orgMembersListQuerySchema = z.object({
  ...offsetPageQueryFields,
  sort: z.string().optional(),
  user: z.string().optional().describe("Name/email search."),
  role: z
    .array(z.enum(["owner", "admin", "member"]))
    .optional()
    .describe("Repeatable or comma-separated roles."),
  membersJoinedFrom: z
    .string()
    .optional()
    .describe("Joined-from date filter (ISO)."),
  membersJoinedTo: z
    .string()
    .optional()
    .describe("Joined-to date filter (ISO)."),
  timezone: z.string().optional(),
});

/** Members are invited/role-assigned by hand-rolled parsing in the service
 * (400s, not 422s): `email` must match the email regex, `role` is rejected. */
export const inviteMemberBodySchema = z.object({
  email: z
    .string()
    .describe("Valid email address; the invitee is lower-cased."),
  role: z
    .enum(["member", "admin"])
    .optional()
    .describe("Role to assign; defaults to member."),
});

export const invitedMemberSchema = z.object({
  id: z.string(),
  email: z.string(),
  role: z.enum(["owner", "admin", "member"]),
  status: z.string(),
  expires_at: z.string(),
  created_at: z.string(),
});

export const inviteMemberResponseSchema = dataEnvelope(
  z.object({
    invitation: invitedMemberSchema,
    warning: z.literal("invitation_created_email_failed").optional(),
  }),
);

export const updateMemberRoleBodySchema = z.object({
  role: z
    .enum(["admin", "member"])
    .describe("Owner is assigned only via ownership transfer."),
});

export const updateMemberRoleResponseSchema = dataEnvelope(
  z.object({
    member: z.object({
      id: z.string(),
      role: z.enum(["owner", "admin", "member"]),
      user_id: z.string(),
    }),
  }),
);

export const memberOwnedContentCountsSchema = z.object({
  documents: z.number().int(),
  folders: z.number().int(),
  datarooms: z.number().int(),
  dataroom_folders: z.number().int(),
});

export const memberOwnedContentResponseSchema = dataEnvelope(
  memberOwnedContentCountsSchema.extend({ total: z.number().int() }),
);

export const transferMemberContentBodySchema = z.object({
  targetMemberId: z.string().min(1),
});

export const transferMemberContentResponseSchema = dataEnvelope(
  z.object({ transferred: memberOwnedContentCountsSchema }),
);

export const orgInvitationRecordSchema = z.object({
  id: z.string(),
  email: z.string(),
  role: z.string(),
  status: z.string(),
  expiresAt: z.string(),
  createdAt: z.string(),
  inviter: z.object({
    user: z.object({
      name: z.string().nullable(),
      email: z.string(),
    }),
  }),
  organization: z
    .object({ id: z.string(), name: z.string(), slug: z.string() })
    .optional(),
});

/** `countOnly=true` returns `{ count }` instead of the paged list. */
export const invitationsListResponseSchema = dataEnvelope(
  z.union([
    z.object({
      invitations: z.array(orgInvitationRecordSchema),
      total: z.number().int(),
      pageCount: z.number().int(),
      servedPage: z.number().int(),
    }),
    z.object({ count: z.number().int() }),
  ]),
);

export const invitationsQuerySchema = z.object({
  ...offsetPageQueryFields,
  countOnly: z
    .literal("true")
    .optional()
    .describe("Return only the pending count."),
  sort: z.string().optional(),
  email: z.string().optional(),
  role: z
    .array(z.enum(["owner", "admin", "member"]))
    .optional()
    .describe("Repeatable or comma-separated roles."),
});

/** The path id is merged into the body by the route wrapper. */
export const updateInvitationRoleBodySchema = z.strictObject({
  role: z.enum(["admin", "member"]),
});

export const updateInvitationRoleResponseSchema = dataEnvelope(
  z.object({
    success: z.literal(true),
    role: z.enum(["admin", "member"]),
  }),
);
