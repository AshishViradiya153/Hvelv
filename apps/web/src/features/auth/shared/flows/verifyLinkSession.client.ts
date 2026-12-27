import "client-only";

/** Remove the one-time verification query after it has been exchanged. */
export function stripVerifySearchParams(): void {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (!url.search) return;
  url.search = "";
  window.history.replaceState(null, "", url.toString());
}

export function obfuscateEmail(email: string): string {
  const atIndex = email.lastIndexOf("@");
  const localPart = atIndex > 0 ? email.slice(0, atIndex) : "";
  const domain = atIndex > 0 ? email.slice(atIndex + 1) : "";
  if (!localPart || !domain) return email;
  if (localPart.length <= 2) return `***@${domain}`;
  return `${localPart.slice(0, 2)}***@${domain}`;
}
