import "server-only";

import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";

import {
  isStrongPassword,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from "@/features/auth/shared/password/passwordRequirements.ts";
import { pathEndsWith } from "@/features/auth/shared/utils/authUtils.ts";

const PASSWORD_TOO_WEAK = "PASSWORD_TOO_WEAK" as const;

const PASSWORD_POLICY_MESSAGE = `Password must be ${PASSWORD_MIN_LENGTH}-${PASSWORD_MAX_LENGTH} characters and include an uppercase letter, a lowercase letter, and a number.`;

/** The field that carries the new password on each endpoint that sets one. */
const PASSWORD_FIELD_BY_PATH = [
  ["/sign-up/email", "password"],
  ["/reset-password", "newPassword"],
  ["/set-password", "newPassword"],
] as const;

function passwordFieldFor(path: string | undefined): string | null {
  return (
    PASSWORD_FIELD_BY_PATH.find(([suffix]) =>
      pathEndsWith(path, suffix),
    )?.[1] ?? null
  );
}

/** Same policy as the client; missing values stay better-auth's concern. */
function passwordPolicyViolation(password: unknown): string | null {
  if (typeof password !== "string") return null;
  return isStrongPassword(password) ? null : PASSWORD_POLICY_MESSAGE;
}

export function passwordPolicy(): BetterAuthPlugin {
  return {
    id: "hvelv-password-policy",
    hooks: {
      before: [
        {
          matcher: (ctx) => passwordFieldFor(ctx.path) !== null,
          handler: createAuthMiddleware(async (ctx) => {
            const field = passwordFieldFor(ctx.path);
            if (!field) return;
            const body = ctx.body as Record<string, unknown> | undefined;
            const violation = passwordPolicyViolation(body?.[field]);
            if (!violation) return;
            throw APIError.from("BAD_REQUEST", {
              message: violation,
              code: PASSWORD_TOO_WEAK,
            });
          }),
        },
      ],
    },
  };
}
