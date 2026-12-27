export function getFileBase(name: string): string {
  const i = name.lastIndexOf(".");
  if (i <= 0 || i === name.length - 1) return name;
  return name.substring(0, i);
}

export function getFileExt(name: string): string {
  const i = name.lastIndexOf(".");
  if (i <= 0 || i === name.length - 1) return "";
  return name.substring(i);
}

export function withPreservedExt(original: string, next: string): string {
  const ext = getFileExt(original.trim());
  const name = next.trim();
  if (!ext) return name;

  const i = name.lastIndexOf(".");
  const hasExt = i > 0 && i < name.length - 1;
  if (!hasExt) return `${name}${ext}`;
  return `${name.substring(0, i)}${ext}`;
}

export function joinFileName(base: string, ext: string): string {
  const name = base.trim();
  const e = ext.trim();
  if (!e) return name;
  return `${name}${e.startsWith(".") ? e : `.${e}`}`;
}
