"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import { useLingui } from "@lingui/react/macro";
import { useQueryState } from "nuqs";

import type { TableActiveFilter } from "@hvelv/ui/components/dataTable/activeFilters";

import { useDocumentValuesFilter } from "@/features/content/hooks/filters/content/useDocumentValuesFilter";
import {
  useDateFilter,
  type DateFilterController,
} from "@/features/content/hooks/filters/shared/useDateFilter";
import { useListValueFilter } from "@/features/content/hooks/filters/shared/useListValueFilter";
import { useMultiSelectActiveItems } from "@/features/content/hooks/filters/shared/useMultiSelectActiveItems";
import {
  useSelectFilterActiveItems,
  type FilterOption,
} from "@/features/content/hooks/filters/shared/useSelectFilterActiveItems";
import { useDateTagFilters } from "@/features/content/hooks/filters/viewers/useDateTagFilters";
import { listPageParser } from "@/features/content/shared/tables/params/tableNuqs.ts";
import type { Room } from "@/features/datarooms";
import { memberLabel, type MemberOption } from "@/features/organization";
import { useTagFilterNavigation, type TagOption } from "@/features/tags";
import { FILE_CATEGORIES, type FileCategory } from "@/lib/constants/fileTypes";
import { QUERY_KEYS } from "@/lib/constants/tableQueryKeys";
import { mergeActiveFilterItems } from "@/lib/filters/activeFilterItems";

type ContentTableTarget = "documents" | "content";

type ContentTagFilter = {
  options: TagOption[];
  selectedIds: string[];
  toggle: (id: string) => void;
  clear: () => void;
};

type ContentUserFilter = {
  enabled: boolean;
  options: FilterOption[];
  selectedId?: string | undefined;
  set: (next: string | null) => void;
  clear: () => void;
};

type ContentDataRoomFilter = {
  enabled: boolean;
  options: FilterOption[];
  selectedId?: string | undefined;
  set: (next: string | null) => void;
  clear: () => void;
};

type ContentUploadedByFilter = {
  enabled: boolean;
  options: FilterOption[];
  selectedId?: string | undefined;
  set: (next: string | null) => void;
  clear: () => void;
};

type ContentFileTypesFilter = {
  enabled: boolean;
  options: FilterOption[];
  selectedIds: string[];
  toggle: (id: string) => void;
  clear: () => void;
};

type ContentViewStatusFilter = {
  enabled: boolean;
  options: FilterOption[];
  selectedId?: string | undefined;
  set: (next: string | null) => void;
  clear: () => void;
};

type ContentLinkStatusFilter = {
  enabled: boolean;
  options: FilterOption[];
  selectedId?: string | undefined;
  set: (next: string | null) => void;
  clear: () => void;
};

type ContentAgreementFilter = {
  enabled: boolean;
  options: FilterOption[];
  selectedId?: string | undefined;
  set: (next: string | null) => void;
  clear: () => void;
};

type ContentLibraryFilter = {
  enabled: boolean;
  options: FilterOption[];
  selectedId?: string | undefined;
  set: (next: string | null) => void;
  clear: () => void;
};

type ContentTableFilterBase = {
  target: ContentTableTarget;
  date: DateFilterController;
  tag: ContentTagFilter;
  items: TableActiveFilter[];
  clearAll: () => void;
};

export type ContentTableFilters = ContentTableFilterBase & {
  user?: ContentUserFilter | undefined;
  dataroom?: ContentDataRoomFilter | undefined;
  uploadedBy?: ContentUploadedByFilter | undefined;
  fileTypes?: ContentFileTypesFilter | undefined;
  viewStatus?: ContentViewStatusFilter | undefined;
  linkStatus?: ContentLinkStatusFilter | undefined;
  agreement?: ContentAgreementFilter | undefined;
  library?: ContentLibraryFilter | undefined;
};

function useContentTableFilterBase(options: {
  target: ContentTableTarget;
  tagOptions: TagOption[];
}): ContentTableFilterBase {
  const { target, tagOptions } = options;
  const { t } = useLingui();

  const date = useDateFilter(target);
  const { selectedTagIds, toggleTagFilter, clearTagFilter } =
    useTagFilterNavigation();

  const [, setDocumentsPage] = useQueryState(
    QUERY_KEYS.documents.page,
    listPageParser,
  );
  const [, setContentPage] = useQueryState(
    QUERY_KEYS.content.page,
    listPageParser,
  );
  const prevTagIdsRef = useRef<string[] | null>(null);

  useEffect(() => {
    const prev = prevTagIdsRef.current;
    prevTagIdsRef.current = selectedTagIds;
    if (prev === null) return;
    if (prev.join(",") !== selectedTagIds.join(",")) {
      if (target === "content") {
        void setContentPage(1);
      } else {
        void setDocumentsPage(1);
      }
    }
  }, [selectedTagIds, setContentPage, setDocumentsPage, target]);

  const { items, clearAll } = useDateTagFilters({
    dateFilter: date,
    dateChip: {
      id: `${target}-created`,
      dateLabel: t`Created`,
      removeTooltip: t`Remove created date filter`,
    },
    selectedTagIds,
    tagOptions,
    removeTagFilter: toggleTagFilter,
    clearTagFilter,
  });

  return {
    target,
    date,
    tag: {
      options: tagOptions,
      selectedIds: selectedTagIds,
      toggle: toggleTagFilter,
      clear: clearTagFilter,
    },
    items,
    clearAll,
  };
}

type DocumentAdvancedFilters = {
  user: NonNullable<ContentTableFilters["user"]>;
  dataroom: NonNullable<ContentTableFilters["dataroom"]>;
  uploadedBy: NonNullable<ContentTableFilters["uploadedBy"]>;
  fileTypes: NonNullable<ContentTableFilters["fileTypes"]>;
  viewStatus: NonNullable<ContentTableFilters["viewStatus"]>;
  linkStatus: NonNullable<ContentTableFilters["linkStatus"]>;
  agreement: NonNullable<ContentTableFilters["agreement"]>;
  library: NonNullable<ContentTableFilters["library"]>;
  items: TableActiveFilter[];
  clearAll: () => void;
};

function useDocumentAdvancedFilters(options: {
  members: MemberOption[];
  datarooms?: Room[] | undefined;
  showLibraryFilter?: boolean | undefined;
  pageTarget?: "documents" | "content" | undefined;
}): DocumentAdvancedFilters {
  const {
    members,
    datarooms,
    showLibraryFilter = false,
    pageTarget = "documents",
  } = options;
  const { t } = useLingui();

  const hasDataRoomFilter = Boolean(datarooms);

  const user = useListValueFilter(QUERY_KEYS.documents.user, pageTarget);
  const dataRoom = useListValueFilter(
    QUERY_KEYS.documents.dataroom,
    pageTarget,
  );
  const uploadedBy = useListValueFilter(
    QUERY_KEYS.documents.uploadedBy,
    pageTarget,
  );
  const fileTypes = useDocumentValuesFilter(
    QUERY_KEYS.documents.types,
    pageTarget,
  );
  const viewStatus = useListValueFilter(
    QUERY_KEYS.documents.viewStatus,
    pageTarget,
  );
  const linkStatus = useListValueFilter(
    QUERY_KEYS.documents.linkStatus,
    pageTarget,
  );
  const agreement = useListValueFilter(
    QUERY_KEYS.documents.agreement,
    pageTarget,
  );
  const library = useListValueFilter(QUERY_KEYS.documents.library, pageTarget);

  const userOptions = useMemo<FilterOption[]>(
    () =>
      members.map((member) => ({
        id: member.id,
        name: memberLabel(member),
      })),
    [members],
  );

  const dataroomOptions = useMemo<FilterOption[]>(
    () => (datarooms ?? []).map((room) => ({ id: room.id, name: room.name })),
    [datarooms],
  );

  const uploadedByOptions = useMemo<FilterOption[]>(
    () => [
      { id: "viewer", name: t`External viewer` },
      { id: "member", name: t`Org member` },
    ],
    [t],
  );

  const viewStatusOptions = useMemo<FilterOption[]>(
    () => [
      { id: "viewed", name: t`Viewed` },
      { id: "unviewed", name: t`Never viewed` },
    ],
    [t],
  );

  const linkStatusOptions = useMemo<FilterOption[]>(
    () => [
      { id: "linked", name: t`Has links` },
      { id: "unlinked", name: t`No links` },
    ],
    [t],
  );

  const agreementOptions = useMemo<FilterOption[]>(
    () => [
      { id: "agreement", name: t`Agreements` },
      { id: "file", name: t`Files` },
    ],
    [t],
  );

  const libraryOptions = useMemo<FilterOption[]>(
    () => [
      { id: "in", name: t`In library` },
      { id: "out", name: t`Room only` },
    ],
    [t],
  );

  const fileTypeOptions = useMemo<FilterOption[]>(() => {
    const labels: Record<FileCategory, string> = {
      pdf: t`PDF`,
      docs: t`Document`,
      sheet: t`Spreadsheet`,
      slides: t`Presentation`,
      cad: t`CAD`,
      image: t`Image`,
      zip: t`Archive`,
      video: t`Video`,
      audio: t`Audio`,
      map: t`Map`,
      email: t`Email`,
    };
    return FILE_CATEGORIES.map((category) => ({
      id: category,
      name: labels[category],
    }));
  }, [t]);

  const userItems = useSelectFilterActiveItems({
    id: "documents-user",
    enabled: true,
    selectedId: user.value,
    options: userOptions,
    labelPrefix: t`User`,
    removeTooltip: t`Remove user filter`,
    clear: user.clear,
  });

  const dataroomItems = useSelectFilterActiveItems({
    id: "documents-dataroom",
    enabled: hasDataRoomFilter,
    selectedId: dataRoom.value,
    options: dataroomOptions,
    labelPrefix: t`Data room`,
    removeTooltip: t`Remove data room filter`,
    clear: dataRoom.clear,
  });

  const uploadedByItems = useSelectFilterActiveItems({
    id: "documents-added-by",
    enabled: true,
    selectedId: uploadedBy.value,
    options: uploadedByOptions,
    labelPrefix: t`Added By`,
    removeTooltip: t`Remove added-by filter`,
    clear: uploadedBy.clear,
  });

  const fileTypeItems = useMultiSelectActiveItems({
    chipIdPrefix: "documents-file-type",
    enabled: true,
    values: fileTypes.values,
    options: fileTypeOptions,
    removeTooltip: t`Remove file type filter`,
    onRemove: fileTypes.toggle,
  });

  const viewStatusItems = useSelectFilterActiveItems({
    id: "documents-view-status",
    enabled: true,
    selectedId: viewStatus.value,
    options: viewStatusOptions,
    labelPrefix: t`Views`,
    removeTooltip: t`Remove view status filter`,
    clear: viewStatus.clear,
  });

  const linkStatusItems = useSelectFilterActiveItems({
    id: "documents-link-status",
    enabled: true,
    selectedId: linkStatus.value,
    options: linkStatusOptions,
    labelPrefix: t`Links`,
    removeTooltip: t`Remove link status filter`,
    clear: linkStatus.clear,
  });

  const agreementItems = useSelectFilterActiveItems({
    id: "documents-agreement",
    enabled: true,
    selectedId: agreement.value,
    options: agreementOptions,
    labelPrefix: t`Agreement`,
    removeTooltip: t`Remove agreement filter`,
    clear: agreement.clear,
  });

  const libraryItems = useSelectFilterActiveItems({
    id: "documents-library",
    enabled: showLibraryFilter,
    selectedId: library.value,
    options: libraryOptions,
    labelPrefix: t`Library`,
    removeTooltip: t`Remove library filter`,
    clear: library.clear,
  });

  const items = useMemo(
    () =>
      mergeActiveFilterItems(
        userItems,
        dataroomItems,
        uploadedByItems,
        fileTypeItems,
        viewStatusItems,
        linkStatusItems,
        agreementItems,
        libraryItems,
      ),
    [
      userItems,
      dataroomItems,
      uploadedByItems,
      fileTypeItems,
      viewStatusItems,
      linkStatusItems,
      agreementItems,
      libraryItems,
    ],
  );

  const clearAll = useCallback(() => {
    user.clear();
    if (hasDataRoomFilter) dataRoom.clear();
    uploadedBy.clear();
    fileTypes.clear();
    viewStatus.clear();
    linkStatus.clear();
    agreement.clear();
    if (showLibraryFilter) library.clear();
  }, [
    user,
    hasDataRoomFilter,
    dataRoom,
    uploadedBy,
    fileTypes,
    viewStatus,
    linkStatus,
    agreement,
    showLibraryFilter,
    library,
  ]);

  return {
    user: {
      enabled: true,
      options: userOptions,
      selectedId: user.value,
      set: user.set,
      clear: user.clear,
    },
    dataroom: {
      enabled: hasDataRoomFilter,
      options: dataroomOptions,
      selectedId: dataRoom.value,
      set: dataRoom.set,
      clear: dataRoom.clear,
    },
    uploadedBy: {
      enabled: true,
      options: uploadedByOptions,
      selectedId: uploadedBy.value,
      set: uploadedBy.set,
      clear: uploadedBy.clear,
    },
    fileTypes: {
      enabled: true,
      options: fileTypeOptions,
      selectedIds: fileTypes.values,
      toggle: fileTypes.toggle,
      clear: fileTypes.clear,
    },
    viewStatus: {
      enabled: true,
      options: viewStatusOptions,
      selectedId: viewStatus.value,
      set: viewStatus.set,
      clear: viewStatus.clear,
    },
    linkStatus: {
      enabled: true,
      options: linkStatusOptions,
      selectedId: linkStatus.value,
      set: linkStatus.set,
      clear: linkStatus.clear,
    },
    agreement: {
      enabled: true,
      options: agreementOptions,
      selectedId: agreement.value,
      set: agreement.set,
      clear: agreement.clear,
    },
    library: {
      enabled: showLibraryFilter,
      options: libraryOptions,
      selectedId: library.value,
      set: library.set,
      clear: library.clear,
    },
    items,
    clearAll,
  };
}

export function useContentFilters(options: {
  tagOptions: TagOption[];
  members: MemberOption[];
  datarooms?: Room[] | undefined;
  showLibraryFilter?: boolean | undefined;
}): ContentTableFilters {
  const { tagOptions, members, datarooms, showLibraryFilter } = options;
  const base = useContentTableFilterBase({ target: "content", tagOptions });
  const advanced = useDocumentAdvancedFilters({
    members,
    datarooms,
    showLibraryFilter,
    pageTarget: "content",
  });

  const items = useMemo(
    () => mergeActiveFilterItems(base.items, advanced.items),
    [base.items, advanced.items],
  );
  const clearAll = useCallback(() => {
    base.clearAll();
    advanced.clearAll();
  }, [base, advanced]);

  return {
    ...base,
    user: advanced.user,
    dataroom: advanced.dataroom,
    uploadedBy: advanced.uploadedBy,
    fileTypes: advanced.fileTypes,
    viewStatus: advanced.viewStatus,
    linkStatus: advanced.linkStatus,
    agreement: advanced.agreement,
    library: advanced.library,
    items,
    clearAll,
  };
}
