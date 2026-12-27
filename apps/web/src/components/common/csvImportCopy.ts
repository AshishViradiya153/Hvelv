"use client";

import { useMemo } from "react";
import type { I18n, MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";

import {
  formatAccessList,
  parseAccessList,
} from "@hvelv/shared/lib/accessList";
import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import { type CsvAccessListCopy } from "@hvelv/ui/components/csvAccessListImport/types";

const entryCount = msg`{count, plural, one {# entry} other {# entries}}`;
const emailCount = msg`{count, plural, one {# email} other {# emails}}`;
const domainCount = msg`{count, plural, one {# domain} other {# domains}}`;
const duplicateCountMsg = msg`{count, plural, one {# duplicate} other {# duplicates}}`;
const rowCount = msg`{count, plural, one {# row} other {# rows}}`;

const titleMsg = msg`Import from CSV`;
const dropHintMsg = msg`Drop a CSV or TXT file here, or`;
const browseMsg = msg`browse`;
const readingMsg = msg`Reading file…`;
const addLabelMsg = msg`Add to list`;
const clearLabelMsg = msg`Clear`;
const noValidEntriesMsg = msg`No valid emails or domains found in this file.`;
const unreadableMsg = msg`Could not read this file. Try a CSV or TXT file.`;
const tooLargeMsg = msg`File is too large. Maximum size is {maxMb} MB.`;
const addedMsg = msg`Added`;
const readyMsg = msg`Ready to add`;
const skippedMsg = msg`Skipped`;
const removeLabelMsg = msg`Remove {item}`;
const editLabelMsg = msg`Edit {item}`;
const editEntryLabelMsg = msg`Edit entry`;
const editPlaceholderMsg = msg`user@example.com or @example.com`;
const saveLabelMsg = msg`Save`;
const cancelLabelMsg = msg`Cancel`;
const invalidEntryMsg = msg`Enter a valid email or domain.`;
const duplicateEntryMsg = msg`This entry is already in the list.`;

function renderCount(
  i18n: I18n,
  descriptor: MessageDescriptor,
  count: number,
): string {
  return msgTr(i18n)(descriptor, { count });
}

export function mergeAccessListItems(current: string, items: string[]): string {
  return formatAccessList([...parseAccessList(current), ...items]);
}

function createCsvImportCopy(i18n: I18n): CsvAccessListCopy {
  const translate = msgTr(i18n);
  const countText = (descriptor: MessageDescriptor, count: number) =>
    renderCount(i18n, descriptor, count);

  return {
    title: translate(titleMsg),
    dropHint: translate(dropHintMsg),
    browse: translate(browseMsg),
    reading: translate(readingMsg),
    addLabel: translate(addLabelMsg),
    clearLabel: translate(clearLabelMsg),
    noValidEntries: translate(noValidEntriesMsg),
    unreadable: translate(unreadableMsg),
    tooLarge: (maxMb) => translate(tooLargeMsg, { maxMb }),
    added: (count) => `${translate(addedMsg)} ${countText(entryCount, count)}`,
    ready: (emails, domains) => {
      const parts: string[] = [];
      if (emails > 0) {
        parts.push(countText(emailCount, emails));
      }
      if (domains > 0) {
        parts.push(countText(domainCount, domains));
      }
      return `${translate(readyMsg)} ${parts.join(" and ")}`;
    },
    duplicatesSkipped: (count) =>
      `${translate(skippedMsg)} ${countText(duplicateCountMsg, count)}`,
    invalidSkipped: (count) =>
      `${translate(skippedMsg)} ${countText(rowCount, count)}`,
    removeLabel: (item) => translate(removeLabelMsg, { item }),
    editLabel: (item) => translate(editLabelMsg, { item }),
    editEntryLabel: translate(editEntryLabelMsg),
    editPlaceholder: translate(editPlaceholderMsg),
    saveLabel: translate(saveLabelMsg),
    cancelLabel: translate(cancelLabelMsg),
    invalidEntry: translate(invalidEntryMsg),
    duplicateEntry: translate(duplicateEntryMsg),
  };
}

export function useCsvImportCopy() {
  const { i18n } = useLingui();
  return useMemo(() => createCsvImportCopy(i18n), [i18n]);
}
