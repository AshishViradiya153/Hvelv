/** OS system files are silently filtered: never uploaded or shown. */
const SYSTEM_FILE_PATTERNS = [
  /^\.DS_Store$/i,
  /^\._.*$/i, // macOS resource fork files
  /^\.AppleDouble$/i,
  /^\.LSOverride$/i,
  /^\.DocumentRevisions-V100$/i,
  /^\.fseventsd$/i,
  /^\.Spotlight-V100$/i,
  /^\.TemporaryItems$/i,
  /^\.Trashes$/i,
  /^\.VolumeIcon\.icns$/i,
  /^\.com\.apple\.timemachine\.donotpresent$/i,

  /^Thumbs\.db$/i,
  /^desktop\.ini$/i,
  /^\.ehthumbs\.db$/i,
  /^ehthumbs_vista\.db$/i,
  /^\$RECYCLE\.BIN$/i,
  /^System Volume Information$/i,

  /^\.directory$/i,
  /^\.dolphin$/i,
  /^\.kde$/i,
  /^\.Trash$/i,
  /^\.Trash-\d+$/i,

  /^\.git$/i,
  /^\.gitignore$/i,
  /^\.svn$/i,
  /^\.hg$/i,
  /^\.bzr$/i,
];

export const isSystemFile = (fileName: string): boolean => {
  if (!fileName) {
    return false;
  }

  const name = fileName.split("/").pop() || fileName;

  return SYSTEM_FILE_PATTERNS.some((pattern) => pattern.test(name));
};
