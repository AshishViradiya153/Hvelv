"use client";

import * as React from "react";
import NextImage from "next/image";
import { Trans, useLingui } from "@lingui/react/macro";
import type { FieldValues } from "react-hook-form";
import { toast } from "sonner";

import { Button } from "@hvelv/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogSection,
  DialogTitle,
} from "@hvelv/ui/components/dialog";
import { FormItem, FormLabel, FormMessage } from "@hvelv/ui/components/form";
import { Image as ImageIcon, Upload, X } from "@hvelv/ui/components/icons";
import { Input } from "@hvelv/ui/components/input";
import { Spinner } from "@hvelv/ui/components/spinner";

import { DialogConfirmFooter } from "@/components/common/utils/DialogConfirmFooter";
import { useUploadImage } from "@/hooks/upload/useUploadImage";
import { isHostedImageUrl } from "@/lib/storage/hostedImageUrl";
import { getImageUrl } from "@/lib/storage/imageUrl";

import { InfoIconWithImage } from "../InfoIconWithImage";
import type { ImageUploadFieldProps } from "./ImageUploadField";

function DragOverlay({
  isCircle,
  size,
  message,
}: {
  isCircle: boolean;
  size: "sm" | "md";
  message: string;
}) {
  const isSmall = size === "sm";
  return (
    <div
      className={`bg-primary/10 absolute inset-0 z-10 flex items-center justify-center backdrop-blur-sm ${
        isCircle ? "rounded-full" : "rounded-md"
      }`}
    >
      <div
        className={`flex flex-col items-center ${isSmall ? "gap-1" : "gap-2"}`}
      >
        <Upload
          className={`text-primary animate-bounce ${
            isSmall ? "h-5 w-5" : "h-8 w-8"
          }`}
        />
        <p
          className={`text-primary font-medium ${
            isSmall ? "text-xs" : "text-sm"
          }`}
        >
          {message}
        </p>
      </div>
    </div>
  );
}

export function ImageUploadFieldInner<
  TFieldValues extends FieldValues = FieldValues,
>({
  label,
  description,
  tooltip,
  tooltipImageName,
  disabled = false,
  accept = "image/*",
  maxSizeMB = 5,
  recommendedWidth,
  recommendedHeight,
  aspectRatio,
  className,
  fixedSize,
  allowUrlInput = true,
  objectFit = "contain",
  uploading = false,
  onUploadStart,
  onUploadComplete,
  onUploadCancel,
  organizationId,
  organizationSlug,
  imageType,
  imageSubtype,
  mode = "create",
  onDeleteImage,
  fieldValue,
  onValueChange,
}: Omit<ImageUploadFieldProps<TFieldValues>, "control" | "name"> & {
  fieldValue: string | undefined;
  onValueChange: (value: string) => void;
}) {
  const fixedSquare =
    fixedSize && fixedSize.width === fixedSize.height ? fixedSize : null;
  const square = Boolean(fixedSquare);

  const { t } = useLingui();
  const getDisplayUrl = React.useCallback(
    (value: string | undefined): string | null => {
      if (!value?.trim()) return null;
      const trimmedValue = value.trim();

      const displayUrl = getImageUrl(trimmedValue);
      return displayUrl || trimmedValue;
    },
    [],
  );

  const preview = getDisplayUrl(fieldValue);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const dropZoneRef = React.useRef<HTMLDivElement>(null);
  const { uploadImage } = useUploadImage();
  const [isUploading, setIsUploading] = React.useState(false);
  const abortControllerRef = React.useRef<AbortController | null>(null);
  const [showDeleteDialog, setShowDeleteDialog] = React.useState(false);
  const [showReplaceDialog, setShowReplaceDialog] = React.useState(false);
  const [isDeleting, setIsDeleting] = React.useState(false);
  const [isDragging, setIsDragging] = React.useState(false);
  const [isHovering, setIsHovering] = React.useState(false);
  const pendingFileRef = React.useRef<File | null>(null);

  if ((disabled || uploading || isUploading) && isDragging) {
    setIsDragging(false);
  }

  const processFile = React.useCallback(
    async (file: File, skipExistingCheck = false) => {
      if (!file.type.startsWith("image/")) {
        toast.error(t`Please select an image file`);
        return;
      }

      const maxSizeBytes = maxSizeMB * 1024 * 1024;

      if (file.size > maxSizeBytes) {
        const fileSizeMB = (file.size / (1024 * 1024)).toFixed(2);
        toast.error(
          t`File size (${fileSizeMB}MB) exceeds the maximum allowed size of ${maxSizeMB}MB`,
        );
        return;
      }

      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;

        if (isUploading) {
          setIsUploading(false);
          onUploadCancel?.();
        }
      }

      const reader = new FileReader();

      reader.onloadend = async () => {
        const result = reader.result;

        if (typeof result !== "string") return;

        const currentValue = fieldValue || "";
        const hasExistingImage = currentValue && isHostedImageUrl(currentValue);

        if (!skipExistingCheck && hasExistingImage) {
          if (mode === "edit") {
            pendingFileRef.current = file;
            setShowReplaceDialog(true);
            return;
          }
          setIsDeleting(true);
          try {
            if (onDeleteImage) {
              await onDeleteImage(currentValue);
            } else {
              // No client delete path: previous image is orphaned.
            }
          } catch (error) {
            console.error("Failed to delete existing image:", error);
          } finally {
            setIsDeleting(false);
          }
        }

        // Failed uploads restore this instead of persisting the data URL;
        // a hosted previous value was already deleted, so it reverts empty.
        const revertValue = isHostedImageUrl(currentValue) ? "" : currentValue;
        onValueChange(result);

        if (
          !organizationId ||
          !organizationSlug ||
          !imageType ||
          !imageSubtype ||
          !result.startsWith("data:image/")
        ) {
          onValueChange(revertValue);
          onUploadComplete?.(null);
          return;
        }

        const controller = new AbortController();
        abortControllerRef.current = controller;

        setIsUploading(true);
        onUploadStart?.();

        try {
          const url = await uploadImage({
            imageSource: result,
            organizationId,
            organizationSlug,
            imageType,
            imageSubtype,
            signal: controller.signal,
          });

          if (controller.signal.aborted) return;

          if (url) {
            onValueChange(url);
            onUploadComplete?.(url);
          } else {
            onValueChange(revertValue);
            onUploadComplete?.(null);
          }
        } catch (error) {
          // Abort comes from handleRemove, which already cleared the value.
          if (error instanceof DOMException && error.name === "AbortError") {
            return;
          }

          console.error("Upload failed:", error);
          onValueChange(revertValue);
          onUploadComplete?.(null);
        } finally {
          abortControllerRef.current = null;
          setIsUploading(false);
        }
      };

      reader.readAsDataURL(file);
    },
    [
      maxSizeMB,
      isUploading,
      organizationId,
      organizationSlug,
      imageType,
      imageSubtype,
      uploadImage,
      onUploadCancel,
      onUploadStart,
      onUploadComplete,
      onValueChange,
      fieldValue,
      mode,
      onDeleteImage,
      t,
    ],
  );

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    void processFile(file);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleClick = () => {
    if (disabled || uploading || isUploading) {
      return;
    }
    fileInputRef.current?.click();
  };

  const handleDropZoneKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " " || e.key === "Spacebar") {
      e.preventDefault();
      handleClick();
    }
  };

  const dropZoneInteractive = !disabled && !uploading && !isUploading;

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!disabled && !uploading && !isUploading) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (
      !dropZoneRef.current?.contains(e.relatedTarget as Node) &&
      e.currentTarget === dropZoneRef.current
    ) {
      setIsDragging(false);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!disabled && !uploading && !isUploading) {
      e.dataTransfer.dropEffect = "copy";
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    if (disabled || uploading || isUploading) {
      return;
    }

    const files = Array.from(e.dataTransfer.files);
    const imageFile = files.find((file) => file.type.startsWith("image/"));

    if (imageFile) {
      void processFile(imageFile);
    } else if (files.length > 0) {
      toast.error(t`Please drop an image file`);
    }
  };

  const handleRemove = async () => {
    if (isUploading && abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
      setIsUploading(false);
      onUploadCancel?.();
    }
    const currentValue = fieldValue || "";
    const hosted = Boolean(currentValue && isHostedImageUrl(currentValue));
    // Edit-mode hosted images confirm first (the dialog deletes server-side);
    // other hosted values delete immediately when a handler is wired.
    if (mode === "edit" && hosted) {
      setShowDeleteDialog(true);
      return;
    }
    if (onDeleteImage && hosted) {
      setIsDeleting(true);
      try {
        await onDeleteImage(currentValue);
      } catch (error) {
        console.error("Failed to delete image:", error);
        toast.error(t`Failed to delete image. Please try again.`);
        setIsDeleting(false);
        return;
      }
      setIsDeleting(false);
    }
    onValueChange("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleConfirmDelete = async () => {
    const currentValue = fieldValue || "";
    if (!currentValue) {
      setShowDeleteDialog(false);
      return;
    }

    setIsDeleting(true);
    try {
      if (onDeleteImage) {
        await onDeleteImage(currentValue);
      }
      onValueChange("");
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      setShowDeleteDialog(false);
      toast.success(t`Image removed successfully`);
    } catch (error) {
      console.error("Failed to delete image:", error);
      toast.error(t`Failed to delete image. Please try again.`);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleConfirmReplace = async () => {
    const currentValue = fieldValue || "";
    if (!currentValue || !pendingFileRef.current) {
      setShowReplaceDialog(false);
      pendingFileRef.current = null;
      return;
    }

    setIsDeleting(true);
    try {
      if (onDeleteImage) {
        await onDeleteImage(currentValue);
      }
    } catch (error) {
      console.error("Failed to delete existing image:", error);
    } finally {
      setIsDeleting(false);
    }

    setShowReplaceDialog(false);
    const fileToProcess = pendingFileRef.current;
    pendingFileRef.current = null;

    await processFile(fileToProcess, true);
  };

  const handleUrlChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onValueChange(e.target.value);
  };

  const aspectRatioSuffix = aspectRatio
    ? t` (${aspectRatio} aspect ratio)`
    : "";

  return (
    <FormItem className={className}>
      <div className="flex items-center gap-1.5">
        <FormLabel>{label}</FormLabel>
        {(tooltip || description) && (
          <InfoIconWithImage
            content={tooltip || description || ""}
            imageName={tooltipImageName}
          />
        )}
      </div>
      {recommendedWidth && recommendedHeight && (
        <p className="text-muted-foreground mt-1 text-xs">
          <Trans>
            Recommended: {recommendedWidth}×{recommendedHeight}px
            {aspectRatioSuffix}
          </Trans>
        </p>
      )}
      <div className="space-y-3">
        {preview ? (
          <div
            ref={dropZoneRef}
            role={dropZoneInteractive ? "button" : undefined}
            tabIndex={dropZoneInteractive ? 0 : undefined}
            aria-label={dropZoneInteractive ? label : undefined}
            onDragEnter={handleDragEnter}
            onDragLeave={handleDragLeave}
            onDragOver={handleDragOver}
            onDrop={handleDrop}
            onClick={dropZoneInteractive ? handleClick : undefined}
            onKeyDown={dropZoneInteractive ? handleDropZoneKeyDown : undefined}
            onMouseEnter={() => {
              if (dropZoneInteractive && !isDragging) {
                setIsHovering(true);
              }
            }}
            onMouseLeave={() => setIsHovering(false)}
            className={`relative border transition-colors ${
              square ? "rounded-full" : "rounded-md"
            } ${
              isDragging ? "border-primary bg-primary/5" : ""
            } ${dropZoneInteractive ? "cursor-pointer" : ""} ${
              fixedSize ? "inline-block p-2" : "p-4"
            }`}
            style={
              fixedSize
                ? {
                    width: `${fixedSize.width + 16}px`,
                    height: `${fixedSize.height + 16}px`,
                  }
                : undefined
            }
          >
            {isDragging && (
              <DragOverlay
                isCircle={!!square}
                size={square ? "sm" : "md"}
                message={square ? t`Drop here` : t`Drop to replace image`}
              />
            )}
            {isHovering &&
              !isDragging &&
              !uploading &&
              !isUploading &&
              !disabled && (
                <div
                  className={`bg-background/90 pointer-events-none absolute inset-0 z-10 flex items-center justify-center backdrop-blur-sm transition-opacity ${
                    square ? "rounded-full" : "rounded-md"
                  }`}
                >
                  <div
                    className={`flex flex-col items-center ${
                      square ? "gap-1" : "gap-2"
                    }`}
                  >
                    <Upload
                      className={`text-primary ${
                        square ? "h-4 w-4" : "h-6 w-6"
                      }`}
                    />
                    <p
                      className={`text-primary font-medium ${
                        square ? "text-xs leading-tight" : "text-xs"
                      }`}
                    >
                      {imageSubtype === "metaFavicon" ||
                      imageSubtype === "avatar" ||
                      label === "Logo"
                        ? t`Click or drop`
                        : square
                          ? t`Click or drag to replace`
                          : t`Click or drag to replace`}
                    </p>
                  </div>
                </div>
              )}
            <div
              className={`relative overflow-hidden ${
                square ? "rounded-full" : fixedSize ? "rounded-md" : "rounded"
              } ${fixedSize ? "h-full w-full" : "w-full"}`}
              style={
                fixedSize
                  ? undefined
                  : uploading || isUploading
                    ? {
                        minHeight: "200px",
                        height: "200px",
                        width: "100%",
                      }
                    : undefined
              }
            >
              {(uploading || isUploading) && (
                <div
                  className={`bg-background/90 absolute inset-0 z-10 flex flex-col backdrop-blur-md ${
                    square
                      ? "rounded-full"
                      : fixedSize
                        ? "rounded-md"
                        : "min-h-[200px] min-w-[300px] rounded"
                  }`}
                >
                  <div className="flex flex-1 flex-col items-center justify-center gap-2">
                    {fixedSize &&
                    (fixedSize.width < 150 || fixedSize.height < 100) ? (
                      <Spinner className="text-foreground h-4 w-4" />
                    ) : (
                      <>
                        <div className="flex items-center gap-2">
                          <Spinner className="text-foreground h-5 w-5" />
                          <span className="text-foreground text-sm font-medium">
                            <Trans>Uploading</Trans>
                          </span>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={handleRemove}
                          disabled={disabled}
                          text={t`Cancel`}
                        />
                      </>
                    )}
                  </div>
                </div>
              )}
              {preview && preview.startsWith("data:") ? (
                // eslint-disable-next-line @next/next/no-img-element -- local data-URL preview, not a static asset
                <img
                  src={preview}
                  alt={t`Preview`}
                  className={
                    fixedSize
                      ? `h-full w-full ${objectFit === "cover" ? "object-cover" : "object-contain"}`
                      : uploading || isUploading
                        ? `h-[200px] w-full ${objectFit === "cover" ? "object-cover" : "object-contain"}`
                        : `h-auto max-h-48 w-full ${objectFit === "cover" ? "object-cover" : "object-contain"}`
                  }
                />
              ) : preview ? (
                <NextImage
                  src={preview}
                  alt={t`Preview`}
                  width={fixedSize?.width || 800}
                  height={fixedSize?.height || 400}
                  className={
                    fixedSize
                      ? `h-full w-full ${objectFit === "cover" ? "object-cover" : "object-contain"}`
                      : uploading || isUploading
                        ? `h-[200px] w-full ${objectFit === "cover" ? "object-cover" : "object-contain"}`
                        : `h-auto max-h-48 w-full ${objectFit === "cover" ? "object-cover" : "object-contain"}`
                  }
                  unoptimized={preview.startsWith("data:")}
                />
              ) : null}
            </div>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="absolute top-1 right-1 z-30"
              onClick={(e) => {
                e.stopPropagation();
                void handleRemove();
              }}
              disabled={disabled || isDeleting || isDragging}
              icon={
                isDeleting ? (
                  <Spinner className="h-4 w-4" />
                ) : (
                  <X className="h-4 w-4" />
                )
              }
            />
            <input
              ref={fileInputRef}
              type="file"
              accept={accept}
              onChange={handleFileSelect}
              className="hidden"
              disabled={disabled}
            />
          </div>
        ) : (
          <div
            ref={dropZoneRef}
            role={dropZoneInteractive ? "button" : undefined}
            tabIndex={dropZoneInteractive ? 0 : undefined}
            aria-label={dropZoneInteractive ? label : undefined}
            onDragEnter={handleDragEnter}
            onDragLeave={handleDragLeave}
            onDragOver={handleDragOver}
            onDrop={handleDrop}
            onClick={dropZoneInteractive ? handleClick : undefined}
            onKeyDown={dropZoneInteractive ? handleDropZoneKeyDown : undefined}
            className={`relative border-2 border-dashed text-center transition-colors ${
              square
                ? "flex flex-col items-center justify-center rounded-full p-4"
                : "rounded-md p-6"
            } ${
              isDragging
                ? "border-primary bg-primary/5"
                : "border-border bg-muted/30"
            } ${disabled || uploading || isUploading ? "opacity-50" : ""} ${
              dropZoneInteractive ? "cursor-pointer" : ""
            }`}
            style={
              fixedSquare
                ? {
                    width: `${fixedSquare.width}px`,
                    height: `${fixedSquare.height}px`,
                  }
                : undefined
            }
          >
            {isDragging && (
              <DragOverlay
                isCircle={!!square}
                size={square ? "sm" : "md"}
                message={square ? t`Drop here` : t`Drop image here`}
              />
            )}
            {square ? (
              <div className="flex h-full w-full items-center justify-center">
                <ImageIcon
                  className={`transition-colors ${
                    isDragging
                      ? "text-primary h-5 w-5"
                      : "text-muted-foreground h-8 w-8"
                  }`}
                />
              </div>
            ) : (
              <>
                <ImageIcon
                  className={`mx-auto mb-2 h-12 w-12 transition-colors ${
                    isDragging ? "text-primary" : "text-muted-foreground"
                  }`}
                />
                <p
                  className={`mb-2 text-sm transition-colors ${
                    isDragging
                      ? "text-primary font-medium"
                      : "text-muted-foreground"
                  }`}
                >
                  {isDragging
                    ? t`Drop your image here`
                    : t`Drag and drop an image, or click to upload`}
                </p>
                <div className="flex justify-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={(e) => {
                      e.stopPropagation();
                      fileInputRef.current?.click();
                    }}
                    disabled={disabled || uploading || isUploading}
                    icon={<Upload className="h-4 w-4" />}
                    text={t`Browse Files`}
                  />
                </div>
              </>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept={accept}
              onChange={handleFileSelect}
              className="hidden"
              disabled={disabled}
            />
          </div>
        )}
        {allowUrlInput && (
          <div>
            <p className="text-muted-foreground mb-1 text-xs">
              <Trans>Or enter image URL:</Trans>
            </p>
            <Input
              type="url"
              placeholder="https://example.com/image.jpg"
              value={
                fieldValue && !fieldValue.startsWith("data:") ? fieldValue : ""
              }
              onChange={handleUrlChange}
              disabled={disabled}
            />
          </div>
        )}
      </div>
      <FormMessage />
      <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t`Remove Image`}</DialogTitle>
          </DialogHeader>
          <DialogSection>
            <DialogDescription className="text-muted-foreground">
              {t`Are you sure you want to remove this image? This will delete the image from storage and cannot be undone.`}
            </DialogDescription>
          </DialogSection>
          <DialogConfirmFooter
            onCancel={() => setShowDeleteDialog(false)}
            onConfirm={() => void handleConfirmDelete()}
            isBusy={isDeleting}
            confirmText={t`Remove Image`}
          />
        </DialogContent>
      </Dialog>
      <Dialog open={showReplaceDialog} onOpenChange={setShowReplaceDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t`Replace Image`}</DialogTitle>
          </DialogHeader>
          <DialogSection>
            <DialogDescription className="text-muted-foreground">
              {t`Are you sure you want to replace this image? This will delete the current image from storage and cannot be undone.`}
            </DialogDescription>
          </DialogSection>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setShowReplaceDialog(false);
                pendingFileRef.current = null;
              }}
              disabled={isDeleting}
              text={t`Cancel`}
            />
            <Button
              type="button"
              variant="default"
              onClick={handleConfirmReplace}
              disabled={isDeleting}
              loading={isDeleting}
              text={t`Replace Image`}
            />
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </FormItem>
  );
}
