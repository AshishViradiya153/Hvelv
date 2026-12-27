import { saveBlobToDisk } from "@/lib/utils/file/downloadFile";

export type Enrollment = {
  totpURI: string;
  backupCodes: string[];
};

const pendingEnrollments = new Map<string, Enrollment>();

export function setPendingEnrollment(
  userId: string,
  enrollment: Enrollment,
): void {
  pendingEnrollments.set(userId, enrollment);
}

export function peekPendingEnrollment(userId: string): Enrollment | null {
  return pendingEnrollments.get(userId) ?? null;
}

export function clearPendingEnrollment(userId: string): void {
  pendingEnrollments.delete(userId);
}

export async function copyBackupCodes(codes: string[]): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(codes.join("\n"));
    return true;
  } catch {
    return false;
  }
}

export function downloadBackupCodes(codes: string[]): void {
  saveBlobToDisk(
    new Blob([codes.join("\n")], { type: "text/plain" }),
    "hvelv-backup-codes.txt",
  );
}

export function totpSecretFromUri(uri: string): string | null {
  try {
    return new URL(uri).searchParams.get("secret");
  } catch {
    return null;
  }
}
