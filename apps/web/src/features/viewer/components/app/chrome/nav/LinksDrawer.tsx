"use client";

import { Plural, Trans, useLingui } from "@lingui/react/macro";

import { Badge } from "@hvelv/ui/components/badge";
import { Button } from "@hvelv/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@hvelv/ui/components/drawer";
import { Link as LinkIcon } from "@hvelv/ui/components/icons";

import { ScaffoldContainer, ScaffoldSection } from "@/components/layouts";
import type { PageLinks } from "@/features/viewer/components/app/hooks/data/useLinks";

interface PageLink {
  href: string;
  coords: string;
}

interface LinksDrawerProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  linksFilter: "all" | "current";
  onFilterChange: (filter: "all" | "current") => void;
  currentPageNumber: number;
  currentPageLinks: PageLink[];
  allLinks: PageLinks[];
  displayedLinks: PageLinks[];
  onLinkClick: (href: string, pageNumber: number) => void;
  getLinkDisplayText: (href: string) => string;
}

export function LinksDrawer({
  isOpen,
  onOpenChange,
  linksFilter,
  onFilterChange,
  currentPageLinks,
  allLinks,
  displayedLinks,
  onLinkClick,
  getLinkDisplayText,
}: LinksDrawerProps) {
  const { t } = useLingui();
  const currentPageLinkCount = currentPageLinks.length;
  const allPagesLinkCount = allLinks.reduce(
    (sum, page) => sum + page.links.length,
    0,
  );

  return (
    <Drawer open={isOpen} onOpenChange={onOpenChange} direction="bottom">
      <DrawerContent className="max-h-[80vh]">
        <DrawerHeader>
          <DrawerTitle>
            <Trans>Document Links</Trans>
          </DrawerTitle>
          <DrawerDescription>
            <Trans>View and navigate to all links in this document</Trans>
          </DrawerDescription>
        </DrawerHeader>

        <div className="overflow-y-auto">
          <ScaffoldContainer size="small">
            <ScaffoldSection isFullWidth className="px-5 py-0! pb-2!">
              <div className="flex items-center justify-center gap-2 border-b pb-4">
                <Button
                  variant={linksFilter === "current" ? "default" : "outline"}
                  onClick={() => onFilterChange("current")}
                  text={t`Current Page (${currentPageLinkCount})`}
                />
                <Button
                  variant={linksFilter === "all" ? "default" : "outline"}
                  onClick={() => onFilterChange("all")}
                  text={t`All Pages (${allPagesLinkCount})`}
                />
              </div>

              <div className="flex flex-col gap-6 pt-4">
                {displayedLinks.length === 0 ? (
                  <p className="py-8 text-center text-inherit opacity-80">
                    <Trans>No links found</Trans>
                  </p>
                ) : (
                  displayedLinks.map((pageRecord) => {
                    const pageNumber = pageRecord.pageNumber;
                    const linkCount = pageRecord.links.length;
                    return (
                      <div
                        key={pageRecord.pageNumber}
                        className="flex flex-col gap-2"
                      >
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" size="small">
                            <Trans>Page {pageNumber}</Trans>
                          </Badge>
                          <span className="text-sm text-inherit opacity-80">
                            <Plural
                              value={linkCount}
                              one="# link"
                              other="# links"
                            />
                          </span>
                        </div>
                        <div className="flex flex-col gap-2 pl-4">
                          {pageRecord.links.map((link, linkIndex) => (
                            <button
                              key={linkIndex}
                              type="button"
                              onClick={() => onLinkClick(link.href, pageNumber)}
                              className="hover:bg-muted flex items-start gap-2 rounded-md p-2 text-left text-inherit transition-colors hover:opacity-80"
                            >
                              <LinkIcon className="mt-0.5 size-4 shrink-0" />
                              <div className="flex min-w-0 flex-1 flex-col gap-1">
                                <span className="text-sm break-all">
                                  {getLinkDisplayText(link.href)}
                                </span>
                                <span className="text-xs break-all text-inherit opacity-60">
                                  {link.href}
                                </span>
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </ScaffoldSection>
          </ScaffoldContainer>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
