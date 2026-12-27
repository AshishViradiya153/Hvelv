import { z } from "zod";

import { EMAIL_REGEX } from "@hvelv/shared/lib/recipientEmails";

import { strongPasswordSchema } from "@/features/auth/shared/password/passwordRequirements.ts";

export type EmailValidationMsgs = {
  emailRequired: string;
  emailInvalid: string;
};

export type PasswordValidationMsgs = EmailValidationMsgs & {
  passwordRequired: string;
  passwordMin: string;
  passwordMax: string;
  passwordRequirements: string;
};

function emailFieldSchema(messages: EmailValidationMsgs) {
  return z
    .string()
    .min(3, messages.emailRequired)
    .regex(EMAIL_REGEX, messages.emailInvalid);
}

export function createAuthEmailSchema(messages: EmailValidationMsgs) {
  return z.object({
    email: emailFieldSchema(messages),
  });
}

export function logInPasswordSchema(
  messages: Pick<
    PasswordValidationMsgs,
    "emailRequired" | "emailInvalid" | "passwordRequired"
  >,
) {
  return createAuthEmailSchema(messages).extend({
    password: z.string().min(1, messages.passwordRequired),
  });
}

export function signUpPasswordSchema(messages: PasswordValidationMsgs) {
  return createAuthEmailSchema(messages).extend({
    password: strongPasswordSchema({
      min: messages.passwordMin,
      max: messages.passwordMax,
      requirements: messages.passwordRequirements,
    }),
  });
}
