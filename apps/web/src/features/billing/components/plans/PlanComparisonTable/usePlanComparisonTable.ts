"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { FEATURE_DATA, type ComparisonFeatureKey } from "@hvelv/stripe/catalog";

import { toggleSetValue } from "@/lib/utils/toggleSetValue";

export function usePlanComparisonTable(
  highlightKeys?: readonly ComparisonFeatureKey[] | undefined,
) {
  const headerScrollRef = useRef<HTMLDivElement>(null);
  const bodyScrollRef = useRef<HTMLDivElement>(null);
  const stickySentinelRef = useRef<HTMLDivElement>(null);
  const stickyBarRef = useRef<HTMLDivElement>(null);
  const syncingScroll = useRef(false);

  const [isStuck, setIsStuck] = useState(false);
  const [expandedSections, setExpandedSections] = useState<Set<string>>(
    () => new Set(FEATURE_DATA.map((cat) => cat.title)),
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [differencesOnly, setDifferencesOnly] = useState(false);

  useEffect(() => {
    const sentinel = stickySentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        setIsStuck(!entry.isIntersecting);
      },
      { threshold: [0], rootMargin: "0px 0px 0px 0px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, []);

  const scrollToHighlighted = useCallback(() => {
    const firstKey = highlightKeys?.[0];
    if (!firstKey) return;
    const row = bodyScrollRef.current?.querySelector<HTMLElement>(
      `[data-comparison-feature="${firstKey}"]`,
    );
    const viewport = stickySentinelRef.current?.closest<HTMLElement>(
      "[data-radix-scroll-area-viewport]",
    );
    if (!row || !viewport) return;

    const headerHeight =
      stickyBarRef.current?.getBoundingClientRect().height ?? 0;
    const offset =
      row.getBoundingClientRect().top -
      viewport.getBoundingClientRect().top -
      headerHeight -
      12;
    viewport.scrollTop = Math.max(0, viewport.scrollTop + offset);
  }, [highlightKeys]);

  const isFiltering = Boolean(searchQuery.trim() || differencesOnly);
  const highlightedCategories = useMemo(() => {
    if (!highlightKeys?.length) return [];
    const highlighted = new Set(highlightKeys);
    return FEATURE_DATA.filter((category) =>
      category.features.some((feature) => highlighted.has(feature.key)),
    ).map((category) => category.title);
  }, [highlightKeys]);

  // Filtering and highlighted rows must be visible even if a section was collapsed.
  const effectiveExpandedSections = useMemo(() => {
    const forced = isFiltering
      ? FEATURE_DATA.map((cat) => cat.title)
      : highlightedCategories;
    if (forced.length === 0) return expandedSections;
    if (forced.every((title) => expandedSections.has(title))) {
      return expandedSections;
    }
    return new Set([...expandedSections, ...forced]);
  }, [expandedSections, highlightedCategories, isFiltering]);

  useEffect(() => {
    if (!highlightKeys?.length) return;
    const frame = requestAnimationFrame(() => {
      scrollToHighlighted();
    });
    return () => cancelAnimationFrame(frame);
  }, [highlightKeys, scrollToHighlighted]);

  function syncHorizontalScroll(source: "header" | "body") {
    if (syncingScroll.current) return;
    const from =
      source === "header" ? headerScrollRef.current : bodyScrollRef.current;
    const to =
      source === "header" ? bodyScrollRef.current : headerScrollRef.current;
    if (!from || !to || Math.abs(from.scrollLeft - to.scrollLeft) <= 1) return;
    syncingScroll.current = true;
    to.scrollLeft = from.scrollLeft;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        syncingScroll.current = false;
      });
    });
  }

  function toggleSection(categoryTitle: string) {
    setExpandedSections((prev) => toggleSetValue(prev, categoryTitle));
  }

  function toggleAll() {
    setExpandedSections((prev) =>
      prev.size === FEATURE_DATA.length
        ? new Set()
        : new Set(FEATURE_DATA.map((cat) => cat.title)),
    );
  }

  return {
    isStuck,
    expandedSections: effectiveExpandedSections,
    allExpanded: effectiveExpandedSections.size === FEATURE_DATA.length,
    searchQuery,
    setSearchQuery,
    differencesOnly,
    setDifferencesOnly,
    toggleSection,
    toggleAll,
    headerScrollRef,
    bodyScrollRef,
    stickySentinelRef,
    stickyBarRef,
    syncHorizontalScroll,
    scrollToHighlighted,
  };
}
