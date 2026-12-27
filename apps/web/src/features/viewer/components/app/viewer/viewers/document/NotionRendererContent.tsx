"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import type { ExtendedRecordMap } from "notion-types";
import { NotionRenderer } from "react-notion-x";

import { cn } from "@hvelv/ui/lib/utils";

import { isSafeLinkHref } from "@/features/viewer/shared/utils/links/linkHrefSafety";

import "react-notion-x/styles.css";

const Collection = dynamic(
  () =>
    import("react-notion-x/third-party/collection").then((m) => m.Collection),
  { ssr: false },
);

const Code = dynamic(
  () => import("react-notion-x/third-party/code").then((m) => m.Code),
  { ssr: false },
);

const Equation = dynamic(
  () => import("react-notion-x/third-party/equation").then((m) => m.Equation),
  { ssr: false },
);

const Pdf = dynamic(
  () => import("react-notion-x/third-party/pdf").then((m) => m.Pdf),
  { ssr: false },
);

const Modal = dynamic(
  () =>
    import("react-notion-x/third-party/modal").then(
      (m) => m.Modal as React.ComponentType<Record<string, unknown>>,
    ),
  { ssr: false },
);

export interface NotionRendererContentProps {
  recordMap: ExtendedRecordMap;
  isDarkMode: boolean;
  blurClassName?: string | undefined;
  onSubPageNavigate: (pageId: string) => void;
  onExternalLinkClick: (href: string) => void;
}

export function NotionRendererContent({
  recordMap,
  isDarkMode,
  blurClassName,
  onSubPageNavigate,
  onExternalLinkClick,
}: NotionRendererContentProps) {
  return (
    <div className={cn("transition-all duration-300", blurClassName)}>
      <NotionRenderer
        recordMap={recordMap}
        fullPage={true}
        darkMode={isDarkMode}
        disableHeader={true}
        previewImages={true}
        components={{
          Collection,
          Code,
          Equation,
          Pdf,
          Modal,
          nextLink: Link,
          PageLink: (props: {
            className: string;
            href: string;
            children: React.ReactNode;
          }) => {
            return (
              <button
                type="button"
                className={cn(
                  props.className,
                  "cursor-pointer transition-opacity hover:opacity-80",
                )}
                onClick={() => {
                  const pageId = props.href.split("/").pop();
                  if (pageId) {
                    onSubPageNavigate(pageId);
                  }
                }}
              >
                {props.children}
              </button>
            );
          },
          Link: (props: {
            href?: string | undefined;
            children: React.ReactNode;
            className?: string | undefined;
            [key: string]: unknown;
          }) => {
            const rawHref = props.href ?? "";
            // Only safe schemes: anything else renders as plain text, never a clickable URL.
            const href = isSafeLinkHref(rawHref) ? rawHref : "";
            if (!href) {
              return <span className={props.className}>{props.children}</span>;
            }
            const isExternalLink =
              href.startsWith("http://") || href.startsWith("https://");
            const isNotionLink =
              href.includes("notion.so") || href.includes("notion.site");

            return (
              <a
                href={href}
                className={cn(
                  props.className,
                  isExternalLink && !isNotionLink && "hover:underline",
                )}
                onClick={(e) => {
                  if (isExternalLink && !isNotionLink) {
                    onExternalLinkClick(href);
                  }
                  if (props["onClick"]) {
                    (
                      props["onClick"] as (
                        e: React.MouseEvent<HTMLAnchorElement>,
                      ) => void
                    )(e);
                  }
                }}
                target={isExternalLink && !isNotionLink ? "_blank" : undefined}
                rel={
                  isExternalLink && !isNotionLink
                    ? "noopener noreferrer"
                    : undefined
                }
              >
                {props.children}
              </a>
            );
          },
        }}
      />
    </div>
  );
}
