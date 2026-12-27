"use client";

import { useCallback } from "react";
import { useLingui } from "@lingui/react/macro";

import { FilterPopoverButton } from "@/components/common/filterPopoverButton";
import { FilterPopoverMenuItem } from "@/components/common/filterPopoverMenu";
import type { ContentTableFilters } from "@/features/content/hooks/filters/content/useContentFilters";

import { SelectFilterPanel } from "./SelectFilterPanel";

const PANEL_TAG = "tag";
const PANEL_USER = "user";
const PANEL_DATAROOM = "dataroom";
const PANEL_UPLOADED_BY = "uploadedBy";
const PANEL_FILE_TYPES = "fileTypes";
const PANEL_VIEW_STATUS = "viewStatus";
const PANEL_LINK_STATUS = "linkStatus";
const PANEL_AGREEMENT = "agreement";
const PANEL_LIBRARY = "library";

type SingleSelectFilter = {
  enabled: boolean;
  options: { id: string; name: string }[];
  selectedId?: string | undefined;
  set: (next: string | null) => void;
};

export function ContentFiltersButton({
  filters,
  disabled = false,
}: {
  filters: ContentTableFilters;
  disabled?: boolean | undefined;
}) {
  const { t } = useLingui();
  const {
    target,
    date,
    tag,
    user,
    dataroom,
    uploadedBy,
    fileTypes,
    viewStatus,
    linkStatus,
    agreement,
    library,
    clearAll,
  } = filters;

  const isFilterActive = Boolean(
    date.isActive ||
    tag.selectedIds.length > 0 ||
    (user?.enabled && user.selectedId) ||
    (dataroom?.enabled && dataroom.selectedId) ||
    (uploadedBy?.enabled && uploadedBy.selectedId) ||
    (fileTypes?.enabled && fileTypes.selectedIds.length > 0) ||
    (viewStatus?.enabled && viewStatus.selectedId) ||
    (linkStatus?.enabled && linkStatus.selectedId) ||
    (agreement?.enabled && agreement.selectedId) ||
    (library?.enabled && library.selectedId),
  );

  const firstActivePanel = useCallback((): string => {
    if (date.isActive) return "date";
    if (tag.selectedIds.length > 0) return PANEL_TAG;
    if (user?.enabled && user.selectedId) return PANEL_USER;
    if (dataroom?.enabled && dataroom.selectedId) return PANEL_DATAROOM;
    if (uploadedBy?.enabled && uploadedBy.selectedId) return PANEL_UPLOADED_BY;
    if (fileTypes?.enabled && fileTypes.selectedIds.length > 0)
      return PANEL_FILE_TYPES;
    if (viewStatus?.enabled && viewStatus.selectedId) return PANEL_VIEW_STATUS;
    if (linkStatus?.enabled && linkStatus.selectedId) return PANEL_LINK_STATUS;
    if (agreement?.enabled && agreement.selectedId) return PANEL_AGREEMENT;
    if (library?.enabled && library.selectedId) return PANEL_LIBRARY;
    return "menu";
  }, [
    date.isActive,
    tag.selectedIds,
    user,
    dataroom,
    uploadedBy,
    fileTypes,
    viewStatus,
    linkStatus,
    agreement,
    library,
  ]);

  /** Single-select handler factory: set toggles, then close. */
  const selectSingle = useCallback(
    (filter: SingleSelectFilter, close: () => void) => (id: string) => {
      if (!filter.enabled) return;
      filter.set(id === filter.selectedId ? null : id);
      close();
    },
    [],
  );

  const filterLabel =
    target === "content" ? t`Filter content` : t`Filter documents`;

  const renderPanel = useCallback(
    ({ panel, close }: { panel: string; close: () => void }) => (
      <>
        {panel === PANEL_TAG ? (
          <SelectFilterPanel
            multiple
            options={tag.options}
            selectedIds={tag.selectedIds}
            onToggle={tag.toggle}
            searchPlaceholder={t`Search tags…`}
            emptyLabel={t`No tags found.`}
            showColorDot
          />
        ) : null}
        {panel === PANEL_USER && user?.enabled ? (
          <SelectFilterPanel
            options={user.options}
            selectedId={user.selectedId}
            onSelect={selectSingle(user, close)}
            searchPlaceholder={t`Search people…`}
            emptyLabel={t`No members found.`}
          />
        ) : null}
        {panel === PANEL_DATAROOM && dataroom?.enabled ? (
          <SelectFilterPanel
            options={dataroom.options}
            selectedId={dataroom.selectedId}
            onSelect={selectSingle(dataroom, close)}
            searchPlaceholder={t`Search data rooms…`}
            emptyLabel={t`No data rooms found.`}
          />
        ) : null}
        {panel === PANEL_UPLOADED_BY && uploadedBy?.enabled ? (
          <SelectFilterPanel
            options={uploadedBy.options}
            selectedId={uploadedBy.selectedId}
            onSelect={selectSingle(uploadedBy, close)}
            searchPlaceholder={t`Search…`}
            emptyLabel={t`No options found.`}
          />
        ) : null}
        {panel === PANEL_FILE_TYPES && fileTypes?.enabled ? (
          <SelectFilterPanel
            multiple
            options={fileTypes.options}
            selectedIds={fileTypes.selectedIds}
            onToggle={fileTypes.toggle}
            searchPlaceholder={t`Search file types…`}
            emptyLabel={t`No file types found.`}
          />
        ) : null}
        {panel === PANEL_VIEW_STATUS && viewStatus?.enabled ? (
          <SelectFilterPanel
            options={viewStatus.options}
            selectedId={viewStatus.selectedId}
            onSelect={selectSingle(viewStatus, close)}
            searchPlaceholder={t`Search…`}
            emptyLabel={t`No options found.`}
          />
        ) : null}
        {panel === PANEL_LINK_STATUS && linkStatus?.enabled ? (
          <SelectFilterPanel
            options={linkStatus.options}
            selectedId={linkStatus.selectedId}
            onSelect={selectSingle(linkStatus, close)}
            searchPlaceholder={t`Search…`}
            emptyLabel={t`No options found.`}
          />
        ) : null}
        {panel === PANEL_AGREEMENT && agreement?.enabled ? (
          <SelectFilterPanel
            options={agreement.options}
            selectedId={agreement.selectedId}
            onSelect={selectSingle(agreement, close)}
            searchPlaceholder={t`Search…`}
            emptyLabel={t`No options found.`}
          />
        ) : null}
        {panel === PANEL_LIBRARY && library?.enabled ? (
          <SelectFilterPanel
            options={library.options}
            selectedId={library.selectedId}
            onSelect={selectSingle(library, close)}
            searchPlaceholder={t`Search…`}
            emptyLabel={t`No options found.`}
          />
        ) : null}
      </>
    ),
    [
      tag,
      user,
      dataroom,
      uploadedBy,
      fileTypes,
      viewStatus,
      linkStatus,
      agreement,
      library,
      selectSingle,
      t,
    ],
  );

  return (
    <FilterPopoverButton
      label={filterLabel}
      isFilterActive={isFilterActive}
      disabled={disabled}
      dateFilter={date}
      initialPanel={firstActivePanel}
      onClearAll={clearAll}
      renderItems={({ openPanel }) => (
        <>
          <FilterPopoverMenuItem
            selected={date.isActive}
            onClick={() => openPanel("date")}
          >
            {t`Date`}
          </FilterPopoverMenuItem>
          <FilterPopoverMenuItem
            selected={tag.selectedIds.length > 0}
            onClick={() => openPanel(PANEL_TAG)}
          >
            {t`Tag`}
          </FilterPopoverMenuItem>
          {user?.enabled ? (
            <FilterPopoverMenuItem
              selected={Boolean(user.selectedId)}
              onClick={() => openPanel(PANEL_USER)}
            >
              {t`User`}
            </FilterPopoverMenuItem>
          ) : null}
          {dataroom?.enabled ? (
            <FilterPopoverMenuItem
              selected={Boolean(dataroom.selectedId)}
              onClick={() => openPanel(PANEL_DATAROOM)}
            >
              {t`Data room`}
            </FilterPopoverMenuItem>
          ) : null}
          {uploadedBy?.enabled ? (
            <FilterPopoverMenuItem
              selected={Boolean(uploadedBy.selectedId)}
              onClick={() => openPanel(PANEL_UPLOADED_BY)}
            >
              {t`Added By`}
            </FilterPopoverMenuItem>
          ) : null}
          {fileTypes?.enabled ? (
            <FilterPopoverMenuItem
              selected={fileTypes.selectedIds.length > 0}
              onClick={() => openPanel(PANEL_FILE_TYPES)}
            >
              {t`File type`}
            </FilterPopoverMenuItem>
          ) : null}
          {viewStatus?.enabled ? (
            <FilterPopoverMenuItem
              selected={Boolean(viewStatus.selectedId)}
              onClick={() => openPanel(PANEL_VIEW_STATUS)}
            >
              {t`Views`}
            </FilterPopoverMenuItem>
          ) : null}
          {linkStatus?.enabled ? (
            <FilterPopoverMenuItem
              selected={Boolean(linkStatus.selectedId)}
              onClick={() => openPanel(PANEL_LINK_STATUS)}
            >
              {t`Links`}
            </FilterPopoverMenuItem>
          ) : null}
          {agreement?.enabled ? (
            <FilterPopoverMenuItem
              selected={Boolean(agreement.selectedId)}
              onClick={() => openPanel(PANEL_AGREEMENT)}
            >
              {t`Agreement`}
            </FilterPopoverMenuItem>
          ) : null}
          {library?.enabled ? (
            <FilterPopoverMenuItem
              selected={Boolean(library.selectedId)}
              onClick={() => openPanel(PANEL_LIBRARY)}
            >
              {t`Library`}
            </FilterPopoverMenuItem>
          ) : null}
        </>
      )}
      renderPanel={renderPanel}
    />
  );
}
