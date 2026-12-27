"use client";

import { type PropsWithChildren, type Ref } from "react";

import { useHorizontalScroll } from "../hooks/useHorizontalScroll";
import { cn } from "../lib/utils";
import { ScrollButtons } from "./scrollButtons";

const scrollContainerClass = cn(
  "flex gap-4 overflow-x-auto scroll-smooth",
  "[-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
);

export function NavMenu({
  ref,
  ...props
}: PropsWithChildren<
  Omit<React.ComponentProps<"nav">, "ref"> & {
    ref?: Ref<HTMLElement> | undefined;
  }
>) {
  const {
    ref: scrollContainerRef,
    canScrollLeft,
    canScrollRight,
    scroll,
  } = useHorizontalScroll<HTMLUListElement>();

  return (
    <nav
      ref={ref}
      aria-label={props["aria-label"] ?? "Navigation"}
      {...props}
      className={cn("relative max-w-full min-w-0 border-b", props.className)}
    >
      <ScrollButtons
        canScrollLeft={canScrollLeft}
        canScrollRight={canScrollRight}
        onScrollLeft={() => scroll("left")}
        onScrollRight={() => scroll("right")}
      />
      <ul ref={scrollContainerRef} className={scrollContainerClass}>
        {props.children}
      </ul>
    </nav>
  );
}

NavMenu.displayName = "NavMenu";

type NavMenuItemProps = PropsWithChildren<{
  className?: string | undefined;
  active: boolean;
}>;

export function NavMenuItem({
  children,
  className,
  active,
  ref,
  ...props
}: NavMenuItemProps & { ref?: Ref<HTMLLIElement> | undefined }) {
  return (
    <li
      ref={ref}
      aria-current={active ? "page" : undefined}
      data-state={active ? "active" : "inactive"}
      className={cn(
        "ring-offset-background focus-visible:ring-ring data-[state=active]:text-foreground text-muted-foreground hover:text-foreground hover:border-foreground! data-[state=active]:border-foreground! inline-flex items-center justify-center border-b-2 border-transparent text-sm whitespace-nowrap transition-all *:py-1.5 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50",
        className,
      )}
      {...props}
    >
      {children}
    </li>
  );
}

NavMenuItem.displayName = "NavMenuItem";
