export { cn } from "cn";

export * from "@hvelv/shared/lib/richText";

export function copyToClipboard(
  text: string,
  onSuccess?: () => void,
  onError?: (err: unknown) => void,
): void {
  navigator.clipboard
    .writeText(text)
    .then(() => onSuccess?.())
    .catch((err: unknown) => onError?.(err));
}

export const stableSort = <T>(arr: T[], compare: (a: T, b: T) => number) =>
  arr
    .map((item, index) => ({ item, index }))
    .sort((a, b) => compare(a.item, b.item) || a.index - b.index)
    .map(({ item }) => item);
