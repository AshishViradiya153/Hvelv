import type { I18n, MessageDescriptor } from "@lingui/core";

export type TrMsg = (descriptor: MessageDescriptor) => string;

export type MsgTr = (
  descriptor: MessageDescriptor,
  values?: Record<string, unknown>,
) => string;

// WeakMap: per-request server i18n instances stay GC-able; client provider
// instance keeps a stable translator identity while mounted.
const msgTrCache = new WeakMap<I18n, MsgTr>();

export function msgTr(i18n: I18n): MsgTr {
  const cached = msgTrCache.get(i18n);
  if (cached) return cached;
  const fn: MsgTr = (descriptor, values) => {
    if (values === undefined) {
      return i18n._(descriptor);
    }

    return i18n._(descriptor.id, values, {
      ...(descriptor.message !== undefined
        ? { message: descriptor.message }
        : {}),
      ...(descriptor.comment !== undefined
        ? { comment: descriptor.comment }
        : {}),
    });
  };
  msgTrCache.set(i18n, fn);
  return fn;
}

/** Source-text rendering for module-level callers without a request locale. */
export function sourceMessageText(
  descriptor: MessageDescriptor,
  values?: Record<string, unknown>,
): string {
  let text = descriptor.message ?? descriptor.id;
  if (values) {
    for (const [key, value] of Object.entries(values)) {
      text = text.replaceAll(`{${key}}`, String(value));
    }
  }
  return text;
}

export function translateOptions<T extends { label: MessageDescriptor }>(
  options: readonly T[],
  translate: MsgTr,
): Array<Omit<T, "label"> & { label: string }> {
  return options.map((option) => ({
    ...option,
    label: translate(option.label),
  }));
}
