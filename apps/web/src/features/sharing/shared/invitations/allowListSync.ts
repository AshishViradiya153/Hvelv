import {
  splitAccessByKind,
  uniqAccessItems,
} from "@hvelv/shared/lib/accessList";

/** Keep domain rules and manual exact emails; drop removed invitees, add active ones. */
export function syncInviteAllowList(
  existing: string[],
  emails: string[],
  removedEmails: readonly string[] = [],
): string[] {
  const { domains, emails: existingEmails } = splitAccessByKind(existing);
  const { emails: next } = splitAccessByKind(emails);
  const removed = new Set(splitAccessByKind([...removedEmails]).emails);
  const manual = existingEmails.filter((email) => !removed.has(email));
  return uniqAccessItems([...domains, ...manual, ...next]);
}
