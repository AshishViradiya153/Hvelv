"use client";

import { useCallback, useRef, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { readRestErrorBody } from "@/lib/api/clientErrors";
import { orgFetch } from "@/lib/fetcher";
import { isHostedImageUrl } from "@/lib/storage/hostedImageUrl";

interface UploadImageOptions {
  imageSource: string;
  organizationId: string;
  organizationSlug: string;
  imageType: "metadata" | "profile";
  imageSubtype: "metaImage" | "metaFavicon" | "avatar" | "logo" | "banner";
  identifier?: string | undefined;
  signal?: AbortSignal | undefined;
}

export function useUploadImage() {
  const { t } = useLingui();
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const abortControllerRef = useRef<AbortController | null>(null);

  const cancelUpload = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
      setUploading(false);
      setProgress(0);
    }
  }, []);

  const uploadImage = useCallback(
    async (options: UploadImageOptions): Promise<string | null> => {
      const {
        imageSource,
        organizationId,
        imageType,
        imageSubtype,
        identifier,
        signal,
      } = options;

      if (!imageSource.trim()) {
        return null;
      }

      const trimmed = imageSource.trim();

      if (isHostedImageUrl(trimmed)) {
        return trimmed;
      }

      if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
        return trimmed;
      }

      if (!trimmed.startsWith("data:image/")) {
        return trimmed;
      }

      cancelUpload();

      const controller = signal ? null : new AbortController();
      if (controller) {
        abortControllerRef.current = controller;
      }

      setUploading(true);
      setProgress(0);

      try {
        const resolvedSignal = signal || controller?.signal;
        const response = await orgFetch(`/api/v1/upload-image`, {
          method: "POST",
          ...(resolvedSignal ? { signal: resolvedSignal } : {}),
          body: (() => {
            const formData = new FormData();
            const match = trimmed.match(/:(.*?);/);
            const mimeType = match?.[1] ?? "image/png";
            const base64 = trimmed.split(",")[1];
            if (!base64) {
              throw new Error("Invalid data URL");
            }

            const byteCharacters = atob(base64);
            const byteNumbers = new Array(byteCharacters.length);
            for (let i = 0; i < byteCharacters.length; i++) {
              byteNumbers[i] = byteCharacters.charCodeAt(i);
            }
            const byteArray = new Uint8Array(byteNumbers);
            const blob = new Blob([byteArray], {
              type: mimeType,
            });
            const filename =
              imageSubtype === "metaFavicon"
                ? "favicon.ico"
                : mimeType === "image/png"
                  ? "image.png"
                  : mimeType === "image/jpeg" || mimeType === "image/jpg"
                    ? "image.jpg"
                    : mimeType === "image/svg+xml"
                      ? "image.svg"
                      : "image";

            formData.append("image", blob, filename);
            formData.append("organizationId", organizationId);
            formData.append("imageType", imageType);
            formData.append("imageSubtype", imageSubtype);
            if (identifier) {
              formData.append("identifier", identifier);
            }
            return formData;
          })(),
        });

        if (!response.ok) {
          const body: unknown = await response.json().catch(() => null);
          throw new Error(
            readRestErrorBody(body, response.status, t`Upload failed`).message,
          );
        }

        const data: unknown = await response.json();
        setProgress(100);
        if (controller) {
          abortControllerRef.current = null;
        }
        const url =
          typeof data === "object" &&
          data !== null &&
          "url" in data &&
          typeof data.url === "string"
            ? data.url
            : null;
        if (!url) {
          throw new Error(t`Upload failed`);
        }
        return url;
      } catch (error) {
        if (controller) {
          abortControllerRef.current = null;
        }
        if (error instanceof Error && error.name === "AbortError") {
          return null;
        }
        console.error("Image upload error:", error);
        toast.error(
          error instanceof Error ? error.message : t`Failed to upload image`,
        );
        return null;
      } finally {
        setUploading(false);
        setProgress(0);
      }
    },
    [cancelUpload, t],
  );

  return { uploadImage, uploading, progress, cancelUpload };
}
