export const SEEK_EVENT = "media-seek";

export const SKIP_SECONDS = 10;

export function dispatchSeek(offset: number) {
  window.dispatchEvent(new CustomEvent(SEEK_EVENT, { detail: offset }));
}
