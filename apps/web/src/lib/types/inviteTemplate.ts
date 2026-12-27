import { z } from "zod";

import {
  INVITATION_LINK_CONTEXT_VALUES,
  type InvitationLinkContext,
} from "@hvelv/db/enums";

export interface InviteTemplateMeta {
  id: string;
  name: string;
  linkTypeContext: InvitationLinkContext | null;
  isDefault: boolean;
  /** Wire dates are ISO strings (JSON transport). */
  createdAt: string;
  updatedAt: string;
}

export type InviteTemplate = InviteTemplateMeta & {
  subject: string;
  body: string;
};

export const inviteTemplateMetaSchema = z.object({
  id: z.string(),
  name: z.string(),
  linkTypeContext: z.enum(INVITATION_LINK_CONTEXT_VALUES).nullable(),
  isDefault: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const inviteTemplateSchema = z.object({
  id: z.string(),
  name: z.string(),
  linkTypeContext: z.enum(INVITATION_LINK_CONTEXT_VALUES).nullable(),
  isDefault: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
  subject: z.string(),
  body: z.string(),
});
