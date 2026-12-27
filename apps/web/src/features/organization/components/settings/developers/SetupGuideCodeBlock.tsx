"use client";

import { Button } from "@hvelv/ui/components/button";

export function SetupGuideCodeBlock({
  title,
  code,
  copyText,
  copying,
  onCopy,
  maxHeight = "max-h-[320px]",
}: {
  title: string;
  code: string;
  copyText: string;
  copying: boolean;
  onCopy: () => Promise<void> | void;
  maxHeight?: string | undefined;
}) {
  return (
    <div className="space-y-2">
      <div className="font-medium">{title}</div>
      <div className="bg-muted/30 rounded-md border p-3">
        <pre
          className={[
            maxHeight,
            "overflow-auto font-mono text-xs leading-relaxed wrap-break-word whitespace-pre-wrap",
          ].join(" ")}
        >
          {code}
        </pre>
      </div>
      <div className="flex justify-end">
        <Button
          type="button"
          variant="secondary"
          loading={copying}
          onClick={onCopy}
          text={copyText}
        />
      </div>
    </div>
  );
}
