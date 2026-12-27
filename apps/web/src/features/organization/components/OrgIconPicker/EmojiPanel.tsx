"use client";

import {
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type Ref,
} from "react";
import { useLingui } from "@lingui/react/macro";

import { cn } from "@hvelv/ui/lib/utils";

import {
  filterOrgEmojis,
  groupEmojisByCategory,
  isOrgEmojiCatalogLoaded,
  loadOrgEmojis,
  type EmojiCategoryId,
} from "./emojis";

export type EmojiPanelHandle = {
  scrollToCategory: (id: EmojiCategoryId) => void;
};

interface EmojiPanelProps {
  disabled?: boolean | undefined;
  query: string;
  onSelect: (emoji: string) => void;
  panelRef?: Ref<EmojiPanelHandle | null> | undefined;
}

export function EmojiPanel({
  disabled,
  query,
  onSelect,
  panelRef,
}: EmojiPanelProps) {
  const { t } = useLingui();
  const scrollRef = useRef<HTMLDivElement>(null);
  const sectionRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  // The panel only mounts when the picker opens, so this is the lazy boundary
  // for the 150 KB+ catalog.
  const [catalogReady, setCatalogReady] = useState(() =>
    isOrgEmojiCatalogLoaded(),
  );
  useEffect(() => {
    if (catalogReady) return;
    let cancelled = false;
    void loadOrgEmojis()
      .then(() => {
        if (!cancelled) setCatalogReady(true);
      })
      .catch(() => {
        // Failed chunk load: stay empty and retry on the next open.
      });
    return () => {
      cancelled = true;
    };
  }, [catalogReady]);

  const sections = useMemo(
    () =>
      catalogReady ? groupEmojisByCategory(filterOrgEmojis(query), t) : [],
    [catalogReady, query, t],
  );

  useImperativeHandle(panelRef, () => ({
    scrollToCategory: (id) => {
      const el = sectionRefs.current.get(id);
      const scroller = scrollRef.current;
      if (!el || !scroller) return;
      scroller.scrollTo({
        top: Math.max(0, el.offsetTop - 4),
        behavior: "smooth",
      });
    },
  }));

  return (
    <div
      ref={scrollRef}
      className="h-[200px] overflow-y-auto overscroll-contain px-1"
    >
      {!catalogReady ? null : sections.length === 0 ? (
        <p className="text-muted-foreground flex h-full items-center justify-center text-sm">
          {t`No matches`}
        </p>
      ) : (
        <div className="flex flex-col gap-3 pb-1">
          {sections.map((section) => (
            <div
              key={section.id}
              ref={(node) => {
                if (node) sectionRefs.current.set(section.id, node);
                else sectionRefs.current.delete(section.id);
              }}
              className="flex flex-col gap-1"
            >
              <p className="text-muted-foreground px-1 text-xs font-medium tracking-wide uppercase">
                {section.label}
              </p>
              <div className="grid grid-cols-10 gap-0">
                {section.items.map((item) => (
                  <button
                    key={`${section.id}-${item.emoji}`}
                    type="button"
                    disabled={disabled}
                    onClick={() => onSelect(item.emoji)}
                    className={cn(
                      "hover:bg-muted focus-visible:ring-ring flex size-8 items-center justify-center rounded-md text-xl leading-none outline-none focus-visible:ring-2",
                      "disabled:pointer-events-none disabled:opacity-50",
                    )}
                    aria-label={item.keywords[0] ?? item.emoji}
                  >
                    <span className="block translate-y-px select-none">
                      {item.emoji}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
