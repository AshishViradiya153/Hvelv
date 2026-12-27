"use client";

import * as React from "react";

import { cn } from "@hvelv/ui/lib/utils";

import {
  BannerDotsFallback,
  DATAROOM_COVER_FRAME_CLASS,
} from "./bannerDotsFallback";
import { Button } from "./button";
import {
  Check,
  Image as ImageIcon,
  Link as LinkIcon,
  Search as SearchIcon,
  Upload,
  UploadCloud,
} from "./icons";
import { Input } from "./input";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";
import { Skeleton } from "./skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./tabs";

const MAX_COVER_BYTES = 5 * 1024 * 1024;
const MAX_COVER_LINK_LENGTH = 2048;
const ACCEPTED_COVER_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
] as const;
const COVER_ACCEPT = ACCEPTED_COVER_MIME_TYPES.join(",");

function isAcceptedCoverImage(file: File): boolean {
  return (ACCEPTED_COVER_MIME_TYPES as readonly string[]).includes(file.type);
}

type DataroomCoverTab = "gallery" | "upload" | "link" | "photos";

function parseCoverLink(value: string): string | null {
  const candidate = value.trim();
  if (!candidate || candidate.length > MAX_COVER_LINK_LENGTH) return null;
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return null;
  }
  if (parsed.protocol === "https:") return candidate;
  if (parsed.protocol === "http:") {
    const host = parsed.hostname.toLowerCase();
    if (host === "localhost" || host === "127.0.0.1" || host === "::1") {
      return candidate;
    }
  }
  return null;
}

export interface UnsplashCoverPhoto {
  id: string;
  thumbUrl: string;
  fullUrl: string;
  alt: string;
  photographerName: string;
  photographerUrl: string;
}

export interface UnsplashSearch {
  photos: UnsplashCoverPhoto[];
  hasMore: boolean;
}

export interface DataroomCoverUnsplash {
  searchPhotos: (query: string, page: number) => Promise<UnsplashSearch>;
  onPick?: ((photo: UnsplashCoverPhoto) => void | Promise<void>) | undefined;
}

export interface DataroomCoverProps {
  readonly url?: string | null | undefined;
  readonly onSelect?: ((url: string) => void) | undefined;
  readonly onUpload?: ((file: File) => void | Promise<void>) | undefined;
  readonly onRemove?: (() => void) | undefined;
  readonly presets?: string[] | undefined;
  readonly unsplash?: DataroomCoverUnsplash | undefined;
  readonly readOnly?: boolean | undefined;
  readonly uploading?: boolean | undefined;
  readonly alt?: string | undefined;
  readonly className?: string | undefined;
}

export function DataroomCover({
  url,
  onSelect,
  onUpload,
  onRemove,
  presets = [],
  unsplash,
  readOnly = false,
  uploading = false,
  alt = "Dataroom cover",
  className,
}: DataroomCoverProps) {
  const fileRef = React.useRef<HTMLInputElement>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [open, setOpen] = React.useState(false);
  const [linkValue, setLinkValue] = React.useState("");
  const [linkTouched, setLinkTouched] = React.useState(false);
  const [linkPreviewOk, setLinkPreviewOk] = React.useState(true);
  const [photoQuery, setPhotoQuery] = React.useState("");
  const [photoItems, setPhotoItems] = React.useState<UnsplashCoverPhoto[]>([]);
  const [photoPage, setPhotoPage] = React.useState(1);
  const [photoHasMore, setPhotoHasMore] = React.useState(false);
  const [photoLoading, setPhotoLoading] = React.useState(false);
  const [photoLoadingMore, setPhotoLoadingMore] = React.useState(false);
  const [photoError, setPhotoError] = React.useState<string | null>(null);
  const [photoSearched, setPhotoSearched] = React.useState(false);
  const [photoActiveQuery, setPhotoActiveQuery] = React.useState("");
  const photoRequestRef = React.useRef(0);
  const [isDragging, setIsDragging] = React.useState(false);
  const [pendingFile, setPendingFile] = React.useState<File | null>(null);
  const [uploadPreview, setUploadPreview] = React.useState<string | null>(null);
  const uploadPreviewRef = React.useRef<string | null>(null);

  const trimmed = url?.trim() ?? "";
  const hasCover = trimmed.length > 0;
  const canUpload = !readOnly && onUpload != null;
  const canRemove = !readOnly && onRemove != null && hasCover;
  const canPickPreset = !readOnly && onSelect != null && presets.length > 0;
  const canUseLink = !readOnly && onSelect != null;
  const canSearchPhotos =
    !readOnly &&
    unsplash != null &&
    (onSelect != null || unsplash.onPick != null);
  const hasPanelActions =
    canUpload || canPickPreset || canUseLink || canSearchPhotos || canRemove;
  const editable = !readOnly && hasPanelActions;

  const defaultTab: DataroomCoverTab = canPickPreset
    ? "gallery"
    : canUpload
      ? "upload"
      : canUseLink
        ? "link"
        : "photos";
  const [tab, setTab] = React.useState<DataroomCoverTab>(defaultTab);

  const handleOpenChange = React.useCallback(
    (next: boolean) => {
      if (!editable) return;
      setOpen(next);
      if (next) {
        setTab(defaultTab);
        setPhotoError(null);
        setLinkValue("");
        setLinkTouched(false);
        setLinkPreviewOk(true);
        setError(null);
        setIsDragging(false);
      } else {
        if (uploadPreviewRef.current) {
          URL.revokeObjectURL(uploadPreviewRef.current);
          uploadPreviewRef.current = null;
        }
        setPendingFile(null);
        setUploadPreview(null);
        setIsDragging(false);
      }
    },
    [defaultTab, editable],
  );

  const selectAndClose = React.useCallback(
    (coverUrl: string) => {
      onSelect?.(coverUrl);
      setOpen(false);
    },
    [onSelect],
  );

  const validLink = parseCoverLink(linkValue);
  const showLinkError = linkTouched && (validLink == null || !linkPreviewOk);

  const [previewLink, setPreviewLink] = React.useState<string | null>(null);
  React.useEffect(() => {
    const timer = setTimeout(
      () => setPreviewLink(parseCoverLink(linkValue)),
      450,
    );
    return () => clearTimeout(timer);
  }, [linkValue]);

  const pickPreset = (preset: string) => {
    selectAndClose(preset);
  };

  const applyLink = React.useCallback(() => {
    setLinkTouched(true);
    if (validLink == null || !linkPreviewOk || !onSelect) return;
    selectAndClose(validLink);
  }, [linkPreviewOk, onSelect, selectAndClose, validLink]);

  const runPhotoSearch = async (
    query: string,
    page: number,
    append: boolean,
  ) => {
    if (!unsplash) return;
    const trimmedQuery = query.trim();
    if (!trimmedQuery) return;
    const requestId = ++photoRequestRef.current;
    if (append) {
      setPhotoLoadingMore(true);
    } else {
      setPhotoLoading(true);
      setPhotoError(null);
      setPhotoItems([]);
      setPhotoHasMore(false);
    }
    try {
      const result = await unsplash.searchPhotos(trimmedQuery, page);
      if (photoRequestRef.current !== requestId) return;
      setPhotoItems((prev) =>
        append ? [...prev, ...result.photos] : result.photos,
      );
      setPhotoHasMore(result.hasMore);
      setPhotoPage(page);
      if (!append) setPhotoActiveQuery(trimmedQuery);
      setPhotoSearched(true);
    } catch {
      if (photoRequestRef.current !== requestId) return;
      if (!append) {
        setPhotoItems([]);
        setPhotoHasMore(false);
      }
      setPhotoError("Photo search failed. Please try again.");
    } finally {
      if (photoRequestRef.current === requestId) {
        setPhotoLoading(false);
        setPhotoLoadingMore(false);
      }
    }
  };

  const pickPhoto = async (photo: UnsplashCoverPhoto) => {
    try {
      const result = unsplash?.onPick
        ? unsplash.onPick(photo)
        : onSelect?.(photo.fullUrl);
      await result;
      setOpen(false);
    } catch {
      setError("Could not apply cover. Please try again.");
    }
  };

  const clearPendingUpload = React.useCallback(() => {
    if (uploadPreviewRef.current) {
      URL.revokeObjectURL(uploadPreviewRef.current);
      uploadPreviewRef.current = null;
    }
    setPendingFile(null);
    setUploadPreview(null);
    setIsDragging(false);
    if (fileRef.current) fileRef.current.value = "";
  }, []);

  React.useEffect(() => {
    return () => {
      if (uploadPreviewRef.current) {
        URL.revokeObjectURL(uploadPreviewRef.current);
      }
    };
  }, []);

  const stageUploadFile = React.useCallback(
    (file: File | undefined) => {
      if (!file || uploading) return;
      if (!isAcceptedCoverImage(file)) {
        setError("Use PNG, JPEG, WebP, or GIF");
        return;
      }
      if (file.size > MAX_COVER_BYTES) {
        setError("Image must be 5MB or smaller");
        return;
      }
      setError(null);
      if (uploadPreviewRef.current) {
        URL.revokeObjectURL(uploadPreviewRef.current);
      }
      const objectUrl = URL.createObjectURL(file);
      uploadPreviewRef.current = objectUrl;
      setPendingFile(file);
      setUploadPreview(objectUrl);
    },
    [uploading],
  );

  const submitUpload = React.useCallback(async () => {
    if (!pendingFile || !onUpload || uploading) return;
    setError(null);
    try {
      await onUpload(pendingFile);
      clearPendingUpload();
      setOpen(false);
    } catch {
      setError("Upload failed. Please try again.");
    }
  }, [clearPendingUpload, onUpload, pendingFile, uploading]);

  const available: DataroomCoverTab[] = [
    ...(canPickPreset ? ["gallery" as const] : []),
    ...(canUpload ? ["upload" as const] : []),
    ...(canUseLink ? ["link" as const] : []),
    ...(canSearchPhotos ? ["photos" as const] : []),
  ];
  const firstAvailable = available[0];
  if (firstAvailable && !available.includes(tab)) {
    setTab(firstAvailable);
  }

  return (
    <div
      data-slot="dataroom-cover"
      className={cn(
        "group relative w-full overflow-hidden border-b",
        DATAROOM_COVER_FRAME_CLASS,
        className,
      )}
      style={{ isolation: "isolate" }}
    >
      {hasCover ? (
        <img
          src={trimmed}
          alt={alt}
          draggable={false}
          className="h-full w-full object-cover object-center select-none"
        />
      ) : (
        <BannerDotsFallback
          withOverlay={false}
          idPrefix="dataroom-cover-dots"
        />
      )}

      {canUpload ? (
        <input
          ref={fileRef}
          type="file"
          accept={COVER_ACCEPT}
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            stageUploadFile(file);
          }}
        />
      ) : null}

      {editable ? (
        <div className="absolute right-3 bottom-3 flex items-center gap-2 opacity-100 transition-opacity duration-150 md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
          <Popover open={open} onOpenChange={handleOpenChange}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                loading={uploading}
                icon={<ImageIcon className="h-3.5 w-3.5" />}
                text={hasCover ? "Change cover" : "Add cover"}
                className="bg-background/90 text-muted-foreground hover:text-foreground h-7 gap-1 text-xs font-normal shadow-sm backdrop-blur"
              />
            </PopoverTrigger>
            <PopoverContent
              align="end"
              sideOffset={6}
              className="w-[25.5rem] gap-0 overflow-hidden p-0"
              onOpenAutoFocus={(event) => event.preventDefault()}
            >
              <Tabs
                value={tab}
                onValueChange={(next) => setTab(next as DataroomCoverTab)}
                className="gap-0"
              >
                {/* Tabs left · Remove right */}
                <div className="flex items-center gap-2 border-b px-2 py-1.5">
                  <TabsList className="shrink-0">
                    {canPickPreset ? (
                      <TabsTrigger value="gallery">Gallery</TabsTrigger>
                    ) : null}
                    {canUpload ? (
                      <TabsTrigger value="upload">Upload</TabsTrigger>
                    ) : null}
                    {canUseLink ? (
                      <TabsTrigger value="link">Link</TabsTrigger>
                    ) : null}
                    {canSearchPhotos ? (
                      <TabsTrigger value="photos">Photos</TabsTrigger>
                    ) : null}
                  </TabsList>

                  {canRemove ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-muted-foreground ml-auto h-7 px-2 text-xs"
                      onClick={() => {
                        onRemove();
                        setOpen(false);
                      }}
                      text="Remove"
                    />
                  ) : null}
                </div>

                <div className="px-2 pt-2">
                  {canPickPreset ? (
                    <TabsContent
                      value="gallery"
                      className="mt-0 grid max-h-80 grid-cols-2 gap-2 overflow-y-auto px-1 pt-1 pb-2"
                    >
                      {presets.map((preset, index) => {
                        const selected = trimmed === preset;
                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => pickPreset(preset)}
                            aria-label={`Use banner ${index + 1}`}
                            aria-pressed={selected}
                            title={`Banner ${index + 1}`}
                            className={cn(
                              "border-border focus-visible:ring-ring/70 relative h-24 overflow-hidden rounded-md border transition-shadow focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:outline-none",
                              selected
                                ? "ring-ring ring-2 ring-offset-1"
                                : "hover:ring-ring hover:ring-2",
                            )}
                          >
                            <img
                              src={preset}
                              alt=""
                              draggable={false}
                              className="h-full w-full object-cover"
                              loading="lazy"
                            />
                            {selected ? (
                              <span className="bg-primary absolute top-1.5 right-1.5 flex h-5 w-5 items-center justify-center rounded-full text-white shadow">
                                <Check className="h-3 w-3" />
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </TabsContent>
                  ) : null}

                  {canUpload ? (
                    <TabsContent value="upload" className="mt-0 pb-2">
                      <div className="flex flex-col gap-2 px-1 pt-1">
                        <button
                          type="button"
                          disabled={uploading}
                          aria-label={
                            uploadPreview
                              ? "Staged cover preview. Activate to choose a different image."
                              : "Choose a cover image"
                          }
                          aria-busy={uploading || undefined}
                          onClick={() => fileRef.current?.click()}
                          onDragEnter={(event) => {
                            event.preventDefault();
                            if (!uploading) setIsDragging(true);
                          }}
                          onDragOver={(event) => {
                            event.preventDefault();
                            if (!uploading) setIsDragging(true);
                          }}
                          onDragLeave={(event) => {
                            event.preventDefault();
                            setIsDragging(false);
                          }}
                          onDrop={(event) => {
                            event.preventDefault();
                            setIsDragging(false);
                            stageUploadFile(event.dataTransfer.files[0]);
                          }}
                          className={cn(
                            "border-border bg-muted/30 hover:bg-muted/60 focus-visible:ring-ring flex h-[132px] flex-col items-center justify-center gap-2 overflow-hidden rounded-md border border-dashed px-4 text-center outline-none focus-visible:ring-2",
                            isDragging && "border-primary bg-primary/5",
                            uploading && "pointer-events-none opacity-60",
                            uploadPreview && "border-solid p-0",
                          )}
                        >
                          {uploadPreview ? (
                            <img
                              src={uploadPreview}
                              alt="Staged cover preview"
                              className="size-full object-cover"
                              draggable={false}
                            />
                          ) : (
                            <>
                              <span className="bg-background text-muted-foreground flex size-10 items-center justify-center rounded-md border">
                                {uploading ? (
                                  <Upload className="size-4 animate-pulse" />
                                ) : (
                                  <UploadCloud className="size-4" />
                                )}
                              </span>
                              <span className="text-sm font-medium">
                                {uploading ? "Uploading…" : "Choose an image"}
                              </span>
                              <span className="text-muted-foreground text-xs">
                                PNG, JPEG, WebP, or GIF · max 5MB
                              </span>
                            </>
                          )}
                        </button>

                        {error ? (
                          <p role="alert" className="text-destructive text-xs">
                            {error}
                          </p>
                        ) : null}

                        <div className="flex items-center justify-between gap-2">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={uploading}
                            className="h-7 text-xs"
                            onClick={() => {
                              clearPendingUpload();
                              setError(null);
                              setOpen(false);
                            }}
                            text="Cancel"
                          />
                          <Button
                            type="button"
                            size="sm"
                            disabled={uploading || !uploadPreview}
                            loading={uploading}
                            className="h-7 text-xs"
                            onClick={() => void submitUpload()}
                            text="Submit"
                          />
                        </div>
                      </div>
                    </TabsContent>
                  ) : null}

                  {canUseLink ? (
                    <TabsContent value="link" className="mt-0 pb-2">
                      <div className="flex flex-col gap-2 px-1 pt-1">
                        <div className="flex flex-col items-center justify-center gap-2 px-4 pt-2 pb-1 text-center">
                          <span className="bg-background text-muted-foreground flex size-10 items-center justify-center rounded-md border">
                            <LinkIcon className="size-4" />
                          </span>
                          <span className="text-sm font-medium">
                            Use an image link
                          </span>
                          <span className="text-muted-foreground text-xs">
                            Paste a direct https link to a PNG, JPEG, WebP, or
                            GIF
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <Input
                            type="url"
                            inputMode="url"
                            placeholder="Paste an image link…"
                            value={linkValue}
                            aria-invalid={showLinkError || undefined}
                            className="h-8 flex-1 text-xs"
                            onChange={(e) => {
                              setLinkValue(e.target.value);
                              setLinkTouched(true);
                              setLinkPreviewOk(true);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                applyLink();
                              }
                            }}
                          />
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            disabled={
                              linkValue.trim().length === 0 ||
                              validLink == null ||
                              !linkPreviewOk
                            }
                            className="h-8 shrink-0 text-xs"
                            onClick={applyLink}
                            text="Submit"
                          />
                        </div>
                        {showLinkError ? (
                          <p role="alert" className="text-destructive text-xs">
                            {validLink == null
                              ? "Enter a valid https image link."
                              : "That link didn't load as an image."}
                          </p>
                        ) : null}
                        {previewLink && linkPreviewOk ? (
                          <div className="border-border h-28 overflow-hidden rounded-md border">
                            <img
                              src={previewLink}
                              alt=""
                              draggable={false}
                              className="h-full w-full object-cover"
                              onLoad={() => setLinkPreviewOk(true)}
                              onError={() => setLinkPreviewOk(false)}
                            />
                          </div>
                        ) : null}

                        <div className="flex items-center justify-between gap-2">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 text-xs"
                            onClick={() => {
                              setLinkValue("");
                              setLinkTouched(false);
                              setLinkPreviewOk(true);
                              setOpen(false);
                            }}
                            text="Cancel"
                          />
                        </div>
                      </div>
                    </TabsContent>
                  ) : null}

                  {canSearchPhotos ? (
                    <TabsContent
                      value="photos"
                      className="mt-0 flex flex-col gap-2 px-1 pt-1 pb-2"
                    >
                      <div className="flex gap-2">
                        <Input
                          type="search"
                          placeholder="Search photos…"
                          value={photoQuery}
                          onChange={(e) => setPhotoQuery(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              void runPhotoSearch(photoQuery, 1, false);
                            }
                          }}
                        />
                        <Button
                          type="button"
                          variant="default"
                          size="sm"
                          loading={photoLoading}
                          icon={<SearchIcon className="h-3.5 w-3.5" />}
                          text="Search"
                          className="shrink-0"
                          disabled={photoQuery.trim().length === 0}
                          onClick={() =>
                            void runPhotoSearch(photoQuery, 1, false)
                          }
                        />
                      </div>
                      {photoError ? (
                        <p role="alert" className="text-destructive text-xs">
                          {photoError}
                        </p>
                      ) : null}
                      {photoLoading ? (
                        <div className="grid grid-cols-3 gap-1.5">
                          {Array.from({ length: 6 }).map((_, index) => (
                            <Skeleton
                              key={index}
                              className="h-16 w-full rounded-md"
                            />
                          ))}
                        </div>
                      ) : null}
                      {!photoLoading &&
                      photoSearched &&
                      photoItems.length === 0 &&
                      !photoError ? (
                        <p className="text-muted-foreground text-xs">
                          No photos found. Try another search.
                        </p>
                      ) : null}
                      {!photoLoading && !photoSearched && !photoError ? (
                        <p className="text-muted-foreground text-xs">
                          Type a keyword above to search free stock photos.
                        </p>
                      ) : null}
                      {photoItems.length > 0 ? (
                        <div className="grid max-h-64 grid-cols-3 gap-1.5 overflow-y-auto">
                          {photoItems.map((photo) => (
                            <button
                              key={photo.id}
                              type="button"
                              onClick={() => pickPhoto(photo)}
                              title={`Photo by ${photo.photographerName} on Unsplash`}
                              aria-label={`Use photo by ${photo.photographerName}`}
                              className="border-border hover:ring-ring group/photo relative h-16 overflow-hidden rounded-md border transition-shadow hover:ring-2 focus-visible:ring-2 focus-visible:outline-none"
                            >
                              <img
                                src={photo.thumbUrl}
                                alt={photo.alt}
                                draggable={false}
                                className="h-full w-full object-cover"
                                loading="lazy"
                              />
                              <span className="absolute inset-x-0 bottom-0 truncate bg-black/55 px-1 py-0.5 text-left text-[10px] text-white opacity-0 transition-opacity group-hover/photo:opacity-100">
                                {photo.photographerName}
                              </span>
                            </button>
                          ))}
                        </div>
                      ) : null}
                      {photoHasMore && photoItems.length > 0 ? (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          loading={photoLoadingMore}
                          text="Load more"
                          className="w-full"
                          onClick={() =>
                            void runPhotoSearch(
                              photoActiveQuery,
                              photoPage + 1,
                              true,
                            )
                          }
                        />
                      ) : null}
                      <p className="text-muted-foreground text-[11px]">
                        Photos provided by Unsplash. Please keep photographer
                        credit visible where the cover is shown.
                      </p>
                    </TabsContent>
                  ) : null}
                </div>
              </Tabs>
            </PopoverContent>
          </Popover>
        </div>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="bg-background/90 text-destructive absolute bottom-3 left-3 rounded-md px-2 py-1 text-xs"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}
