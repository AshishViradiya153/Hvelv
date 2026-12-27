"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import {
  ALL_COLS,
  COL_LABELS,
  DEFAULT_COLS,
  type ContactCol,
} from "@/features/content/shared/exports/columns/contactsColumns.ts";
import {
  initialExportDatesFromTable,
  type ExportInitialDates,
} from "@/features/content/shared/exports/exportDatePresets.ts";
import {
  setVerifiedParam,
  type YesNoFilter,
} from "@/features/content/shared/tables/params/tableParams.ts";
import { QUERY_KEYS } from "@/lib/constants/tableQueryKeys";

import { ExportDialog, type ExportArgs } from "./ExportDialog";
import { exportEndpoint } from "./ExportDialog/exportEndpoint";
import type { ExportDialogBaseProps } from "./ExportDialog/types";
import {
  useColumnCatalog,
  useExportTranslate,
} from "./ExportDialog/useColumnCatalog";

type Props = ExportDialogBaseProps & {
  verifiedOnly: boolean;
  isArchived: boolean;
  search?: string | undefined;
  tagIds?: string[] | undefined;
  sort?: string | undefined;
  fromIso?: string | null | undefined;
  toIso?: string | null | undefined;
  downloadedOnly?: boolean | undefined;
  invited?: YesNoFilter | undefined;
  internal?: YesNoFilter | undefined;
  roomId?: string | undefined;
};

export function ExportContactsDialog({
  onOpenChange,
  timezone,
  verifiedOnly,
  isArchived,
  search,
  tagIds,
  sort,
  fromIso,
  toIso,
  downloadedOnly = false,
  invited,
  internal,
  roomId,
  rowCount,
}: Props) {
  const { t } = useLingui();
  const tr = useExportTranslate();
  const columns = useColumnCatalog(tr, ALL_COLS, DEFAULT_COLS, COL_LABELS);
  const dates: ExportInitialDates = initialExportDatesFromTable(
    { fromIso, toIso },
    timezone,
  );

  const hasSearch = Boolean(search?.trim());

  const notes: string[] = [];
  if (isArchived) notes.push(t`This export includes archived contacts only.`);
  if (verifiedOnly) notes.push(t`This export has the verified filter applied.`);
  if (hasSearch) notes.push(t`This export has the search filter applied.`);
  if ((tagIds ?? []).length > 0) {
    notes.push(t`This export has the tag filter applied.`);
  }
  if (downloadedOnly) {
    notes.push(t`This export has the downloaded filter applied.`);
  }
  if (invited) notes.push(t`This export has the invitation filter applied.`);
  if (internal) notes.push(t`This export has the internal filter applied.`);
  if (roomId) notes.push(t`This export has the room filter applied.`);
  const filterNote = notes.length > 0 ? notes.join(" ") : null;

  function buildEndpoint(args: ExportArgs<ContactCol>) {
    return exportEndpoint(args, {
      timezone,
      path: "/api/internal/contacts/export",
      dateKeys: {
        start: QUERY_KEYS.viewers.createdFrom,
        end: QUERY_KEYS.viewers.createdTo,
      },
      extra: (params) => {
        if (isArchived) params.set("isArchived", "true");
        if (sort) params.set("sort", sort);
        if (search?.trim()) params.set("search", search.trim());
        const ids = (tagIds ?? []).flatMap((id) => {
          const trimmed = id.trim();
          return trimmed ? [trimmed] : [];
        });
        if (ids.length > 0) params.set("tagId", ids.join(","));
        setVerifiedParam(params, verifiedOnly, QUERY_KEYS.viewers.verifiedOnly);
        if (downloadedOnly) params.set(QUERY_KEYS.viewers.downloaded, "1");
        if (invited) params.set(QUERY_KEYS.viewers.invited, invited);
        if (internal) params.set(QUERY_KEYS.viewers.internal, internal);
        if (roomId) params.set(QUERY_KEYS.viewers.room, roomId);
      },
    });
  }

  return (
    <ExportDialog
      onOpenChange={onOpenChange}
      title={<Trans>Export contacts</Trans>}
      timezone={timezone}
      columns={columns}
      filterNote={filterNote}
      rowCount={rowCount}
      fallbackFilename="contacts"
      buildEndpoint={buildEndpoint}
      initialPreset={dates.initialPreset}
      initialRange={dates.initialRange}
    />
  );
}
