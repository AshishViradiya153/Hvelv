import { z } from "zod";

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export type PasswordRequirementKey =
  "number" | "uppercase" | "lowercase" | "minLength";

export type PasswordChecks = Record<PasswordRequirementKey, boolean>;

export function getPasswordChecks(password: string): PasswordChecks {
  return {
    number: /[0-9]/.test(password),
    uppercase: /[A-Z]/.test(password),
    lowercase: /[a-z]/.test(password),
    minLength: password.length >= PASSWORD_MIN_LENGTH,
  };
}

export function isStrongPassword(password: string): boolean {
  if (password.length > PASSWORD_MAX_LENGTH) return false;
  const checks = getPasswordChecks(password);
  return (
    checks.number && checks.uppercase && checks.lowercase && checks.minLength
  );
}

export function strongPasswordSchema(messages: {
  min: string;
  max: string;
  requirements: string;
}) {
  return z
    .string()
    .min(PASSWORD_MIN_LENGTH, messages.min)
    .max(PASSWORD_MAX_LENGTH, messages.max)
    .refine(isStrongPassword, { error: messages.requirements });
}

export function resetPasswordSchema(messages: {
  min: string;
  max: string;
  requirements: string;
  confirmRequired: string;
  mismatch: string;
}) {
  return z
    .object({
      password: strongPasswordSchema({
        min: messages.min,
        max: messages.max,
        requirements: messages.requirements,
      }),
      confirmPassword: z.string().min(1, messages.confirmRequired),
    })
    .refine((data) => data.password === data.confirmPassword, {
      error: messages.mismatch,
      path: ["confirmPassword"],
    });
}

export type ResetValues = z.infer<ReturnType<typeof resetPasswordSchema>>;
