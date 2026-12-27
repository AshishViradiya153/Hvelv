"use client";

import { useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { Button } from "@hvelv/ui/components/button";
import { Link as LinkIcon } from "@hvelv/ui/components/icons";
import { Input } from "@hvelv/ui/components/input";

interface LinkPanelProps {
  disabled?: boolean | undefined;
  onSelect: (src: string) => void;
  onCancel: () => void;
}

function isLikelyImageUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export function LinkPanel({ disabled, onSelect, onCancel }: LinkPanelProps) {
  const { t } = useLingui();
  const [link, setLink] = useState("");

  const submitLink = () => {
    const trimmed = link.trim();
    if (!trimmed) {
      toast.error(t`Paste an image URL`);
      return;
    }
    if (!isLikelyImageUrl(trimmed)) {
      toast.error(t`Enter a valid http(s) image URL`);
      return;
    }
    onSelect(trimmed);
    setLink("");
  };

  return (
    <div className="flex flex-col gap-2 px-1 pt-1">
      <div className="flex flex-col items-center justify-center gap-2 px-4 pt-2 pb-1 text-center">
        <span className="bg-background text-muted-foreground flex size-10 items-center justify-center rounded-md border">
          <LinkIcon className="size-4" />
        </span>
        <span className="text-sm font-medium">{t`Use an image link`}</span>
        <span className="text-muted-foreground text-xs">
          {t`Paste a direct http(s) link to a PNG, JPEG, WebP, or GIF`}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <Input
          value={link}
          onChange={(event) => setLink(event.target.value)}
          placeholder={t`Paste an image link…`}
          disabled={disabled}
          className="h-8 flex-1 text-xs"
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              submitLink();
            }
          }}
        />
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={disabled || link.trim().length === 0}
          className="h-8 shrink-0 text-xs"
          onClick={submitLink}
          text={t`Submit`}
        />
      </div>

      <div className="flex items-center justify-between gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={disabled}
          className="h-7 text-xs"
          onClick={() => {
            setLink("");
            onCancel();
          }}
          text={t`Cancel`}
        />
      </div>
    </div>
  );
}
