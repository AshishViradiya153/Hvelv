"use client";

import { useMemo } from "react";
import type { MessageDescriptor } from "@lingui/core";
import { useLingui } from "@lingui/react/macro";

import { msgTr, type MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import type { ColCatalog } from "./types";

/** The dialog's translator, one per locale render. */
export function useExportTranslate(): MsgTr {
  const { i18n } = useLingui();
  return useMemo(() => msgTr(i18n), [i18n]);
}

/** Translate one column catalog the same way on every export dialog. */
export function useColumnCatalog<T extends string>(
  tr: MsgTr,
  all: readonly T[],
  defaults: readonly T[],
  labels: Record<T, MessageDescriptor>,
): ColCatalog<T> {
  return useMemo(
    () => ({
      all,
      defaults,
      labels: Object.fromEntries(
        all.map((col) => [col, tr(labels[col])]),
      ) as Record<T, string>,
    }),
    [tr, all, defaults, labels],
  );
}
