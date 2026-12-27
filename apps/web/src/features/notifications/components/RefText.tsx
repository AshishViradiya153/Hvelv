"use client";

import * as React from "react";
import { useRouter } from "next/navigation";

import { cn } from "@hvelv/ui/lib/utils";

import { parseRefs, refHref } from "../refs";

interface RefTextProps {
  text: string | null | undefined;
  organizationSlug?: string | null | undefined;
  className?: string | undefined;
  linkClassName?: string | undefined;
  onOpen?: ((href: string) => void) | undefined;
}

/** Ref tokens render as real anchors sitting above the row's stretched title button. */
export function RefText({
  text,
  organizationSlug,
  className,
  linkClassName,
  onOpen,
}: RefTextProps) {
  const router = useRouter();
  const open = React.useCallback(
    (href: string) => {
      if (onOpen) onOpen(href);
      else router.push(href);
    },
    [onOpen, router],
  );
  const parsed = React.useMemo(() => {
    if (!text) return null;
    const segments = parseRefs(text);
    const hasRefs = segments.some((segment) => segment.ref);
    const occurrence = new Map<string, number>();
    const keyed = segments.map((segment) => {
      const base = segment.ref
        ? `${segment.ref.kind}:${segment.ref.id}`
        : `text:${segment.text}`;
      const seen = occurrence.get(base) ?? 0;
      occurrence.set(base, seen + 1);
      return { segment, key: `${base}#${seen}` };
    });
    return { keyed, hasRefs };
  }, [text]);
  if (!parsed) return null;

  const { keyed, hasRefs } = parsed;

  return (
    <span className={className}>
      {keyed.map(({ segment, key }) => {
        if (!segment.ref) {
          return hasRefs ? (
            <span key={key} className="text-muted-foreground">
              {segment.text}
            </span>
          ) : (
            <React.Fragment key={key}>{segment.text}</React.Fragment>
          );
        }
        const { label, kind, id } = segment.ref;
        const href = refHref(kind, id, organizationSlug);
        if (!href) {
          return <React.Fragment key={key}>{label}</React.Fragment>;
        }
        return (
          <a
            key={key}
            href={href}
            title={label}
            onClick={(event) => {
              event.preventDefault();
              open(href);
            }}
            className={cn(
              "text-foreground relative z-10 font-medium underline-offset-2 hover:underline hover:decoration-dotted focus-visible:underline focus-visible:decoration-dotted focus-visible:outline-none",
              linkClassName,
            )}
          >
            {label}
          </a>
        );
      })}
    </span>
  );
}
