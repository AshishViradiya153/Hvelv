"use server";

import { z } from "zod";

import { organizationIdSchema } from "@hvelv/shared/lib/ids";

import {
  withActionAuth,
  withActionAuthAndOrg,
  type ActionContext,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { fromZodError } from "@/lib/api/errors";
import { checkAccount } from "@/lib/deletion/checkAccount";
import { checkOrg } from "@/lib/deletion/checkOrg";
import type { DeleteCheck, DeleteCheckInput } from "@/lib/deletion/types";

const inputSchema = z.discriminatedUnion("target", [
  z.object({
    target: z.literal("account"),
  }),
  z.object({
    target: z.literal("organization"),
    organizationId: organizationIdSchema,
  }),
]);

export async function loadDeleteCheck(
  input: DeleteCheckInput,
): Promise<ActionOutcome<DeleteCheck>> {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) {
    const { error } = fromZodError(parsed.error);
    return { success: false, error: error.message };
  }
  const validated = parsed.data;

  if (validated.target === "account") {
    return withActionAuth<typeof validated, DeleteCheck>(
      async (context: ActionContext) => {
        const check = await checkAccount(context.user.id);
        return { success: true, data: check };
      },
    )(validated);
  }

  return withActionAuthAndOrg<typeof validated, DeleteCheck>(
    async (context: OrgActionContext, orgInput: typeof validated) => {
      const check = await checkOrg({
        organizationId: orgInput.organizationId,
        role: context.organizationMember.role,
      });

      return { success: true, data: check };
    },
    { organizationIdParam: "organizationId" },
  )(validated);
}
