const ORG_APP_SECTIONS = [
  "account",
  "agreements",
  "contacts",
  "dashboard",
  "datarooms",
  "downloads",
  "file-requests",
  "links",
  "notifications",
  "personal",
  "settings",
] as const;

const ORG_APP_SECTION_SET = new Set<string>(ORG_APP_SECTIONS);

export function isOrgAppSection(segment: string): boolean {
  return ORG_APP_SECTION_SET.has(segment);
}
