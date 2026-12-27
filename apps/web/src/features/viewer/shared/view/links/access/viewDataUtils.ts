export interface Payload {
  downloadOnly?: boolean | undefined;
  file?: string | undefined;
  pages?:
    | Array<{ url: string; pageNumber: number; file?: string | undefined }>
    | null
    | undefined;
  externalUri?: string | undefined;
}

export function hasContent(data: Payload | null | undefined): boolean {
  if (!data) return false;
  return Boolean(
    data.downloadOnly ||
    data.file?.trim() ||
    (data.pages && data.pages.length > 0) ||
    data.externalUri?.trim(),
  );
}
