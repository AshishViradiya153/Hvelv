import { useCallback, useMemo } from "react";

import {
  isExternalHttpUrl,
  resolvePdfLinkTarget,
} from "@/features/viewer/shared/utils/links/pdfLinkTarget";

type PageLink = { href: string; coords: string };

interface Page {
  pageNumber: number;
  pageLinks?: PageLink[] | undefined;
}

export interface PageLinks {
  pageNumber: number;
  links: PageLink[];
}

function selectExternalLinks(links: PageLink[] | undefined): PageLink[] {
  return links?.filter((link) => isExternalHttpUrl(link.href)) ?? [];
}

export function useLinks(
  pages: Page[],
  currentPageNumber: number,
  currentPage: Page | null,
  linksFilter: "all" | "current",
) {
  const allLinks = useMemo<PageLinks[]>(() => {
    const result: PageLinks[] = [];
    for (const page of pages) {
      const links = selectExternalLinks(page.pageLinks);
      if (links.length > 0) {
        result.push({ pageNumber: page.pageNumber, links });
      }
    }
    return result;
  }, [pages]);

  const currentPageLinks = useMemo(
    () => selectExternalLinks(currentPage?.pageLinks),
    [currentPage],
  );

  const displayedLinks = useMemo<PageLinks[]>(() => {
    if (linksFilter === "current") {
      return [
        { pageNumber: currentPageNumber, links: currentPageLinks },
      ].filter((item) => item.links.length > 0);
    }
    return allLinks;
  }, [linksFilter, currentPageNumber, currentPageLinks, allLinks]);

  const getLinkDisplayText = useCallback((href: string) => {
    const target = resolvePdfLinkTarget(href);
    if (target?.kind !== "external") return href;
    try {
      return new URL(target.url).hostname;
    } catch {
      return href;
    }
  }, []);

  return {
    allLinks,
    currentPageLinks,
    displayedLinks,
    getLinkDisplayText,
    hasLinks: allLinks.length > 0,
  };
}
