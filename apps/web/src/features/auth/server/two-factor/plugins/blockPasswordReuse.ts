import "server-only";

import type { BetterAuthPlugin } from "better-auth";
import {
  APIError,
  createAuthMiddleware,
  getSessionFromCtx,
} from "better-auth/api";

import { pathEndsWith } from "@/features/auth/shared/utils/authUtils.ts";

const PASSWORD_REUSED_CODE = "PASSWORD_REUSED" as const;

function readBodyString(body: unknown, key: string): string | undefined {
  if (typeof body !== "object" || body === null || !(key in body)) {
    return undefined;
  }
  const value: unknown = body[key as keyof typeof body];
  return typeof value === "string" ? value : undefined;
}

export function blockPasswordReuse(): BetterAuthPlugin {
  return {
    id: "block-password-reuse",
    hooks: {
      before: [
        {
          matcher(ctx) {
            return (
              pathEndsWith(ctx.path, "/reset-password") ||
              pathEndsWith(ctx.path, "/set-password")
            );
          },
          handler: createAuthMiddleware(async (ctx) => {
            if (pathEndsWith(ctx.path, "/set-password")) {
              // Same reuse policy as reset: compare against the signed-in
              // user's credential hash (BA verifies currentPassword itself).
              const newPassword = readBodyString(ctx.body, "newPassword");
              // context.session is null in before-hooks; resolve lazily.
              const session = await getSessionFromCtx(ctx).catch(() => null);
              const userId = session?.user.id;
              if (!newPassword || !userId) return;
              const accounts =
                await ctx.context.internalAdapter.findAccounts(userId);
              const credential = accounts.find(
                (account) => account.providerId === "credential",
              );
              const currentHash = credential?.password;
              if (!credential || !currentHash) return;
              const isSame = await ctx.context.password.verify({
                hash: currentHash,
                password: newPassword,
              });
              if (!isSame) return;
              throw APIError.from("BAD_REQUEST", {
                message:
                  "New password must be different from your current password",
                code: PASSWORD_REUSED_CODE,
              });
            }
            const token =
              readBodyString(ctx.body, "token") ||
              readBodyString(ctx.query, "token");
            const newPassword = readBodyString(ctx.body, "newPassword");
            if (!token || newPassword === undefined) return;

            const verification =
              await ctx.context.internalAdapter.findVerificationValue(
                `reset-password:${token}`,
              );
            if (!verification || new Date(verification.expiresAt) < new Date())
              return;

            const accounts = await ctx.context.internalAdapter.findAccounts(
              verification.value,
            );
            const credential = accounts.find(
              (account) => account.providerId === "credential",
            );
            const currentHash = credential?.password;
            if (!credential || !currentHash) return;

            const isSame = await ctx.context.password.verify({
              hash: currentHash,
              password: newPassword,
            });
            if (!isSame) return;

            throw APIError.from("BAD_REQUEST", {
              message:
                "New password must be different from your current password",
              code: PASSWORD_REUSED_CODE,
            });
          }),
        },
      ],
    },
  };
}
