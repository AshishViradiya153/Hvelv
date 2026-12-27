export function createLinkKey(groupId?: string) {
  return groupId ? "g" : "c";
}

export function csvImportKeys(groupId?: string, isApple = false) {
  const letter = groupId ? "g" : "c";
  return isApple ? [`ctrl+${letter}`] : [`shift+${letter}`];
}

export function csvImportKbdText(groupId?: string, isApple = false) {
  const letter = groupId ? "G" : "C";
  return isApple ? `⌃${letter}` : `⇧${letter}`;
}
