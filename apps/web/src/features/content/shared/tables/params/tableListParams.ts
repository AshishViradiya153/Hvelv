"use client";

import { useCallback, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { createParser, parseAsBoolean, useQueryState } from "nuqs";

import { flushNuqsUpdates, NUQS_OPTIONS } from "@hvelv/shared/lib/nuqs";

import {
  useTablePageState,
  useTablePerPageState,
  useTableSortState,
  useTableTextFilterState,
} from "@/hooks/query/useTableUrlState";

export type ContactsListTab = "active" | "archived";

const contactsTabParser = createParser({
  parse(value) {
    if (value === "archived" || value === "archive") return "archived";
    if (value === "active" || value === "all") return "active";
    return null;
  },
  serialize(value: ContactsListTab) {
    return value;
  },
})
  .withDefault("active")
  .withOptions(NUQS_OPTIONS);

export function useContactsListParams() {
  const [activeTab, setActiveTab] = useQueryState("tab", contactsTabParser);
  const rawTab = useSearchParams().get("tab");
  const isArchived = activeTab === "archived";

  useEffect(() => {
    if (rawTab === "all" || rawTab === "archive") {
      void setActiveTab(rawTab === "archive" ? "archived" : "active");
    }
  }, [rawTab, setActiveTab]);

  const { page, setPage } = useTablePageState("page");
  const perPage = useTablePerPageState("perPage", 10);
  const { sortParam: sort } = useTableSortState("viewersSort", [
    { id: "lastActivity", desc: true },
  ]);
  const nameSearch = useTableTextFilterState("name");

  return {
    activeTab,
    setActiveTab,
    isArchived,
    page,
    setPage,
    perPage,
    sort,
    nameSearch,
  };
}

export function useDomainsListParams(defaultPageSize = 10) {
  const [archivedParam, setArchivedParam] = useQueryState(
    "archived",
    parseAsBoolean.withOptions(NUQS_OPTIONS),
  );
  const archived = archivedParam === true;
  const { page, setPage } = useTablePageState("domainsPage");
  const setArchived = useCallback(
    (value: boolean) => {
      // Tab switch changes the result set size: land on page 1 atomically
      // instead of stranding the user on an empty deep page.
      flushNuqsUpdates(setArchivedParam(value ? true : null), setPage(1));
    },
    [setArchivedParam, setPage],
  );
  const pageSize = useTablePerPageState("domainsPerPage", defaultPageSize);
  const { sortParam: sort } = useTableSortState("domainsSort", [
    { id: "createdAt", desc: true },
  ]);
  const verified = useTableTextFilterState("verified");
  const slug = useTableTextFilterState("slug");

  return {
    archived,
    setArchived,
    page,
    setPage,
    pageSize,
    sort,
    verified,
    slug,
  };
}
