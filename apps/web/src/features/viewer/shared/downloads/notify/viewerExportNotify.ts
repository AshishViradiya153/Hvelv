import { canonicalEmail, EMAIL_REGEX } from "@hvelv/shared/lib/recipientEmails";

export type ViewerExportNotify = {
  email: string;
  emailOptIn: boolean;
};

export function confirmViewerExportNotify(input: {
  knownEmail: string | null | undefined;
  typedEmail: string;
  emailOptIn: boolean;
}):
  | { ok: true; value: ViewerExportNotify }
  | { ok: false; reason: "invalid_email" } {
  const known = input.knownEmail ? canonicalEmail(input.knownEmail) : "";
  const typed = canonicalEmail(input.typedEmail);

  if (!input.emailOptIn) {
    if (known) {
      if (!EMAIL_REGEX.test(known)) {
        return { ok: false, reason: "invalid_email" };
      }
      return { ok: true, value: { email: known, emailOptIn: false } };
    }
    return { ok: true, value: { email: "", emailOptIn: false } };
  }

  if (typed) {
    if (!EMAIL_REGEX.test(typed)) {
      return { ok: false, reason: "invalid_email" };
    }
    return { ok: true, value: { email: typed, emailOptIn: true } };
  }
  if (known) {
    if (!EMAIL_REGEX.test(known)) {
      return { ok: false, reason: "invalid_email" };
    }
    return { ok: true, value: { email: known, emailOptIn: true } };
  }
  return { ok: false, reason: "invalid_email" };
}
