export { extensionOf } from "@/lib/storage/fileName";

export function depthOfPath(path: string | null): number {
  if (!path) return 0;
  return path.split("/").filter(Boolean).length;
}
