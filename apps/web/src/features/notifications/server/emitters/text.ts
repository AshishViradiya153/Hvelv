import "server-only";

import { plainBodyText } from "@/features/notifications/shared/bodies";

/** Entities notification copy can name and redirect to. */
export type RefKind = "viewer" | "link" | "room" | "member";

/** Characters that would corrupt the `[[label|kind:id]]` token. */
const TOKEN_UNSAFE = /[[\]|]/;

/** Neutralizes `[[...]]` in untrusted prose; the separator stays invisible. */
export function plain(text: string): string {
  return plainBodyText(text);
}

/** Marks a redirectable entity; the panel resolves the route per org. */
export function ref(
  label: string | null | undefined,
  kind: RefKind,
  id: string | null | undefined,
): string {
  const text = label?.trim() ?? "";
  if (!text) return "";
  if (!id || TOKEN_UNSAFE.test(text)) return plain(text);
  return `[[${text}|${kind}:${id}]]`;
}
