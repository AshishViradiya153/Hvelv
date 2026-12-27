"use client";

import { useMemo } from "react";

import { sanitizeRichTextHtml } from "@/lib/utils/sanitizeRichTextHtml";

interface MarkdownTextProps {
  text: string;
}

export function MarkdownText({ text }: MarkdownTextProps) {
  // Sanitize at the sink: callers pass pre-escaped strings today, but nothing
  // stops a future caller from passing user input into innerHTML.
  const safeHtml = useMemo(() => sanitizeRichTextHtml(text), [text]);
  return (
    <p
      className="prose-sm prose-code:rounded-md prose-code:bg-muted prose-code:p-1 prose-code:text-[.8125rem] prose-code:font-medium prose-code:font-mono prose-code:text-foreground wrap-break-word"
      style={{
        wordBreak: "break-word",
        overflowWrap: "anywhere",
        whiteSpace: "normal",
        maxWidth: "100%",
        display: "block",
        width: "100%",
      }}
      dangerouslySetInnerHTML={{ __html: safeHtml }}
    />
  );
}
