import {
  isValidInviteEmail,
  type InviteFailure,
  type InviteRole,
} from "@/features/organization/hooks/members/useInviteMember";

export type { InviteRole };

export interface InviteRow {
  id: string;
  email: string;
  role: InviteRole;
  error?: string | undefined;
}

export function createInviteRow(role: InviteRole = ""): InviteRow {
  return { id: crypto.randomUUID(), email: "", role };
}

export function validateRows(
  rows: InviteRow[],
  messages: { invalidEmail: string; duplicateEmail: string },
): {
  rows: InviteRow[];
  members: Array<{ email: string; role: InviteRole }>;
  ok: boolean;
} {
  const seen = new Set<string>();
  const members: Array<{ email: string; role: InviteRole }> = [];
  let ok = true;

  const nextRows = rows.map((row) => {
    const email = row.email.trim();
    if (!email) return { ...row, error: undefined };

    if (!isValidInviteEmail(email)) {
      ok = false;
      return { ...row, error: messages.invalidEmail };
    }

    const key = email.toLowerCase();
    if (seen.has(key)) {
      ok = false;
      return { ...row, error: messages.duplicateEmail };
    }

    seen.add(key);
    members.push({ email, role: row.role });
    return { ...row, error: undefined };
  });

  return { rows: nextRows, members, ok };
}

export function applyFailures(
  rows: InviteRow[],
  failures: InviteFailure[],
): InviteRow[] {
  const errorByEmail = new Map(
    failures.map((failure) => [failure.email.toLowerCase(), failure.error]),
  );
  const failedRows = rows.flatMap((row) => {
    const error = errorByEmail.get(row.email.trim().toLowerCase());
    return error ? [{ ...row, error }] : [];
  });
  return failedRows.length > 0 ? failedRows : [createInviteRow()];
}
