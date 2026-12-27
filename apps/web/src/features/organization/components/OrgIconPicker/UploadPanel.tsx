"use client";

import { useCallback, useRef, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { Button } from "@hvelv/ui/components/button";
import { Upload, UploadCloud } from "@hvelv/ui/components/icons";
import { cn } from "@hvelv/ui/lib/utils";

import { fileToDataUrl } from "@/lib/utils/file/fileToDataUrl";

const ACCEPT = "image/png,image/jpeg,image/webp,image/gif";
const MAX_BYTES = 10 * 1024 * 1024;

interface UploadPanelProps {
  disabled?: boolean | undefined;
  onSelect: (src: string) => void;
  onCancel: () => void;
}

function isAcceptedImage(file: File): boolean {
  return (
    file.type === "image/png" ||
    file.type === "image/jpeg" ||
    file.type === "image/webp" ||
    file.type === "image/gif"
  );
}

export function UploadPanel({
  disabled,
  onSelect,
  onCancel,
}: UploadPanelProps) {
  const { t } = useLingui();
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isReading, setIsReading] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);

  const busy = disabled || isReading;

  const clearPending = () => {
    setPreview(null);
    if (inputRef.current) inputRef.current.value = "";
  };

  const handleFile = useCallback(
    async (file: File | undefined) => {
      if (!file || busy) return;

      if (!isAcceptedImage(file)) {
        toast.error(t`Use PNG, JPEG, WebP, or GIF`);
        return;
      }

      if (file.size > MAX_BYTES) {
        toast.error(t`Image must be 10MB or smaller`);
        return;
      }

      setIsReading(true);
      try {
        const dataUrl = await fileToDataUrl(file);
        setPreview(dataUrl);
      } catch (error) {
        console.error(error);
        toast.error(t`Failed to read image file`);
      } finally {
        setIsReading(false);
      }
    },
    [busy, t],
  );

  const submitFile = () => {
    if (!preview) return;
    onSelect(preview);
    clearPending();
  };

  return (
    <div className="flex flex-col gap-2 px-1 pt-1">
      <button
        type="button"
        disabled={busy}
        onClick={() => inputRef.current?.click()}
        onDragEnter={(event) => {
          event.preventDefault();
          if (!busy) setIsDragging(true);
        }}
        onDragOver={(event) => {
          event.preventDefault();
          if (!busy) setIsDragging(true);
        }}
        onDragLeave={(event) => {
          event.preventDefault();
          setIsDragging(false);
        }}
        data-prevent-global-drop="true"
        onDrop={(event) => {
          event.preventDefault();
          setIsDragging(false);
          void handleFile(event.dataTransfer.files[0]);
        }}
        className={cn(
          "border-border bg-muted/30 hover:bg-muted/60 focus-visible:ring-ring flex h-[132px] flex-col items-center justify-center gap-2 overflow-hidden rounded-md border border-dashed px-4 text-center outline-none focus-visible:ring-2",
          isDragging && "border-primary bg-primary/5",
          busy && "pointer-events-none opacity-60",
          preview && "border-solid p-0",
        )}
      >
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element -- local data URL preview
          <img
            src={preview}
            alt=""
            className="size-full object-contain"
            draggable={false}
          />
        ) : (
          <>
            <span className="bg-background text-muted-foreground flex size-10 items-center justify-center rounded-md border">
              {isReading ? (
                <Upload className="size-4 animate-pulse" />
              ) : (
                <UploadCloud className="size-4" />
              )}
            </span>
            <span className="text-sm font-medium">
              {isReading ? t`Reading…` : t`Choose an image`}
            </span>
            <span className="text-muted-foreground text-xs">
              {t`PNG, JPEG, WebP, or GIF · max 10MB`}
            </span>
          </>
        )}
      </button>

      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        className="hidden"
        disabled={busy}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          void handleFile(file);
        }}
      />

      <div className="flex items-center justify-between gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={busy}
          className="h-7 text-xs"
          onClick={() => {
            clearPending();
            onCancel();
          }}
          text={t`Cancel`}
        />
        <Button
          type="button"
          size="sm"
          disabled={busy || !preview}
          className="h-7 text-xs"
          onClick={submitFile}
          text={t`Submit`}
        />
      </div>
    </div>
  );
}
