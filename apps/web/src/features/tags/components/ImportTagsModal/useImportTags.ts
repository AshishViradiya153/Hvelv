"use client";

import { useCallback, useMemo, useRef, useState, useTransition } from "react";
import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { applyImportedTags, isPendingTagId } from "@/features/tags/client";
import useTags from "@/features/tags/hooks/useTags";
import {
  downloadTagImportTemplate,
  parseTagImportFile,
} from "@/features/tags/shared/import/readTagImport";
import {
  TAG_IMPORT_LIMITS,
  validateImportedTags,
  type ImportedTag,
} from "@/features/tags/shared/import/tagImport";
import { tagNameKey } from "@/features/tags/shared/nameKey";
import { importTags } from "@/lib/actions/tag";

export type TagImportPhase = "upload" | "review" | "creating";

/** Imported tag with a stable key so edits follow the row, not its index. */
export type ImportedTagRow = ImportedTag & { rowKey: string };

export interface ImportTagsSummary {
  created: Array<{ id: string; name: string; color: string | null }>;
  createdCount: number;
  skippedCount: number;
  skipped: string[];
}

interface ImportTagsOptions {
  organizationSlug: string;
  organizationId: string;
  onClose: () => void;
  onSuccess?: ((summary: ImportTagsSummary) => void) | undefined;
}

export function useImportTags({
  organizationSlug,
  organizationId,
  onClose,
  onSuccess,
}: ImportTagsOptions) {
  const { i18n, t } = useLingui();
  const tr = useMemo(() => msgTr(i18n), [i18n]);
  const inputRef = useRef<HTMLInputElement>(null);
  const inFlightRef = useRef(false);
  const submitKeyRef = useRef<{ sig: string; key: string } | null>(null);

  const [phase, setPhase] = useState<TagImportPhase>("upload");
  const [dragging, setDragging] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [tags, setTags] = useState<ImportedTagRow[] | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [newTagKeys, setNewTagKeys] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [pending, startTransition] = useTransition();

  const { tags: existingTags } = useTags({ organizationSlug });

  const existingTagKeys = useMemo(
    () =>
      new Set(
        existingTags
          .filter((tag) => !isPendingTagId(tag.id))
          .map((tag) => tagNameKey(tag.name)),
      ),
    [existingTags],
  );
  const existingMatches = useMemo(
    () =>
      tags
        ? tags
            .filter((tag) => existingTagKeys.has(tagNameKey(tag.name)))
            .map((tag) => tag.name)
        : [],
    [existingTagKeys, tags],
  );
  const reviewIssues = useMemo(
    () => (tags ? validateImportedTags(tags, tr) : []),
    [tags, tr],
  );

  const reset = useCallback(() => {
    setPhase("upload");
    setFileName(null);
    setTags(null);
    setErrors([]);
    setSubmitError(null);
    setNewTagKeys(new Set());
    setParsing(false);
    submitKeyRef.current = null;
    if (inputRef.current) inputRef.current.value = "";
  }, []);

  const closeModal = useCallback(() => {
    reset();
    onClose();
  }, [onClose, reset]);

  const onParse = useCallback(
    async (file: File) => {
      setParsing(true);
      setErrors([]);
      setSubmitError(null);
      setFileName(file.name);

      try {
        const result = await parseTagImportFile(file, tr);

        if (result.errors.length > 0) {
          setTags(null);
          setErrors(result.errors);
          setPhase("upload");
          return;
        }

        setTags(
          result.tags.map((tag) => ({ ...tag, rowKey: crypto.randomUUID() })),
        );
        setErrors([]);
        setPhase("review");
      } catch (error) {
        setTags(null);
        setErrors([
          error instanceof Error
            ? error.message
            : t`Failed to read spreadsheet`,
        ]);
        setPhase("upload");
      } finally {
        setParsing(false);
      }
    },
    [t, tr],
  );

  const onFile = useCallback(
    (file: File | undefined | null) => {
      if (!file || parsing) return;
      void onParse(file);
    },
    [onParse, parsing],
  );

  const onDownloadTemplate = useCallback(() => {
    void downloadTagImportTemplate(tr).catch(() => {
      toast.error(t`Failed to download template`);
    });
  }, [t, tr]);

  const removeTag = useCallback(
    (index: number) => {
      const removed = tags?.[index];
      setTags((current) =>
        current
          ? current.filter((_, currentIndex) => currentIndex !== index)
          : current,
      );
      if (removed) {
        setNewTagKeys((prev) => {
          if (!prev.has(removed.rowKey)) return prev;
          const next = new Set(prev);
          next.delete(removed.rowKey);
          return next;
        });
      }
      setSubmitError(null);
    },
    [tags],
  );

  const updateTag = useCallback(
    (index: number, patch: Partial<ImportedTag>) => {
      const target = tags?.[index];
      setTags((current) =>
        current
          ? current.map((tag, currentIndex) =>
              currentIndex === index ? { ...tag, ...patch } : tag,
            )
          : current,
      );
      // Only a committed name ends "new"; a color change must not make a
      // placeholder permanent.
      if (target && patch.name !== undefined) {
        setNewTagKeys((prev) => {
          if (!prev.has(target.rowKey)) return prev;
          const next = new Set(prev);
          next.delete(target.rowKey);
          return next;
        });
      }
      setSubmitError(null);
    },
    [tags],
  );

  const addTag = useCallback(() => {
    if (!tags || tags.length >= TAG_IMPORT_LIMITS.maxCount) return;
    const row: ImportedTagRow = {
      name: "",
      color: null,
      rowKey: crypto.randomUUID(),
    };
    setTags([...tags, row]);
    setNewTagKeys((prev) => new Set(prev).add(row.rowKey));
    setSubmitError(null);
  }, [tags]);

  const onCreate = useCallback(() => {
    // reviewIssues already covers emptiness, name/color shapes and the cap.
    if (!tags || reviewIssues.length > 0 || inFlightRef.current) {
      return;
    }
    if (!organizationId) {
      setSubmitError(t`Organization is required`);
      return;
    }

    inFlightRef.current = true;
    setSubmitError(null);
    setPhase("creating");

    startTransition(async () => {
      try {
        const payload = tags.map(({ name, color }) => ({
          name: name.trim(),
          color,
        }));
        const sig = JSON.stringify(payload);
        if (submitKeyRef.current?.sig !== sig) {
          submitKeyRef.current = { sig, key: crypto.randomUUID() };
        }

        const result = await importTags({
          organizationId,
          tags: payload,
          idempotencyKey: submitKeyRef.current.key,
        });

        if (!result.success) {
          setSubmitError(result.error);
          setPhase("review");
          return;
        }

        const { created, createdCount, skipped, skippedCount } = result.data;
        try {
          await applyImportedTags(organizationSlug, organizationId, created);
        } catch (error) {
          console.error("[tags] Failed to sync imported tags:", error);
        }

        if (createdCount === 0) {
          toast.message(
            t`No new tags created. ${skippedCount} already existed.`,
          );
        } else if (skippedCount > 0) {
          toast.success(
            t`Created ${plural(createdCount, { one: "# tag", other: "# tags" })} and skipped ${skippedCount} existing`,
          );
        } else {
          toast.success(
            t`Created ${plural(createdCount, { one: "# tag", other: "# tags" })}`,
          );
        }

        onSuccess?.({
          created: created.map((tag) => ({
            id: tag.id,
            name: tag.name,
            color: tag.color,
          })),
          createdCount,
          skippedCount,
          skipped,
        });
        closeModal();
      } catch (error) {
        setSubmitError(
          error instanceof Error ? error.message : t`Failed to import tags`,
        );
        setPhase("review");
      } finally {
        inFlightRef.current = false;
      }
    });
  }, [
    closeModal,
    onSuccess,
    organizationId,
    organizationSlug,
    reviewIssues,
    tags,
    t,
  ]);

  return {
    phase,
    dragging,
    setDragging,
    parsing,
    fileName,
    tags,
    errors,
    existingMatches,
    reviewIssues,
    submitError,
    pending,
    maxTags: TAG_IMPORT_LIMITS.maxCount,
    inputRef,
    onFile,
    onDownloadTemplate,
    reset,
    closeModal,
    onCreate,
    removeTag,
    updateTag,
    addTag,
    newTagKeys,
  };
}
