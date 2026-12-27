"use client";

import { useMemo } from "react";
import { Plural, Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { DialogSection } from "@hvelv/ui/components/dialog";
import { FileSpreadsheet, Plus } from "@hvelv/ui/components/icons";

import type {
  ImportedTag,
  TagImportIssue,
} from "@/features/tags/shared/import/tagImport";
import { tagNameKey } from "@/features/tags/shared/nameKey";

import { TagImportRow } from "./TagImportRow";
import type { ImportedTagRow } from "./useImportTags";

const MAX_VISIBLE_ISSUES = 5;

interface TagImportReviewProps {
  fileName?: string | null | undefined;
  tags: ImportedTagRow[];
  existingMatches?: string[] | undefined;
  reviewIssues?: TagImportIssue[] | undefined;
  submitError: string | null;
  disabled?: boolean | undefined;
  newTagKeys?: ReadonlySet<string> | undefined;
  canAdd?: boolean | undefined;
  onUpdate: (index: number, patch: Partial<ImportedTag>) => void;
  onRemove: (index: number) => void;
  onAdd: () => void;
}

export function TagImportReview({
  fileName = null,
  tags,
  existingMatches = [],
  reviewIssues = [],
  submitError,
  disabled = false,
  newTagKeys,
  canAdd = true,
  onUpdate,
  onRemove,
  onAdd,
}: TagImportReviewProps) {
  const { t } = useLingui();

  const nameCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const tag of tags) {
      const key = tagNameKey(tag.name);
      if (!key) continue;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  }, [tags]);

  const invalidIndexes = useMemo(
    () =>
      new Set(
        reviewIssues
          .map((issue) => issue.index)
          .filter((index): index is number => index !== null),
      ),
    [reviewIssues],
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <DialogSection className="shrink-0 space-y-3 overflow-visible pb-2">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {fileName ? (
            <div className="text-muted-foreground flex min-w-0 items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 shrink-0" />
              <span className="truncate">{fileName}</span>
            </div>
          ) : null}
          <div className="flex-1" />
          <p className="text-muted-foreground text-xs">
            <Plural value={tags.length} one="# tag" other="# tags" />
          </p>
        </div>

        {existingMatches.length > 0 ? (
          <div className="border-border/60 bg-muted/30 text-muted-foreground rounded-lg border px-3 py-2 text-sm">
            <p>
              <Plural
                value={existingMatches.length}
                one="# tag already exists and will be skipped."
                other="# tags already exist and will be skipped."
              />
            </p>
            {existingMatches.length <= 5 ? (
              <p className="mt-1 truncate text-xs">
                {existingMatches.join(", ")}
              </p>
            ) : null}
          </div>
        ) : null}

        {reviewIssues.length > 0 ? (
          <div
            role="alert"
            className="border-destructive/30 bg-destructive/5 text-destructive rounded-lg border px-3 py-2 text-sm"
          >
            <ul className="list-inside list-disc space-y-1">
              {reviewIssues.slice(0, MAX_VISIBLE_ISSUES).map((issue) => (
                <li key={`${issue.index ?? "list"}-${issue.message}`}>
                  {issue.message}
                </li>
              ))}
            </ul>
            {reviewIssues.length > MAX_VISIBLE_ISSUES ? (
              <p className="mt-1 text-xs">
                <Plural
                  value={reviewIssues.length - MAX_VISIBLE_ISSUES}
                  one="and # more issue"
                  other="and # more issues"
                />
              </p>
            ) : null}
          </div>
        ) : null}

        {submitError ? (
          <div
            role="alert"
            className="border-destructive/30 bg-destructive/5 text-destructive rounded-lg border px-3 py-2 text-sm"
          >
            {submitError}
          </div>
        ) : null}
      </DialogSection>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-3">
        <div className="bg-muted/30 space-y-1 rounded-lg border p-2">
          {tags.length === 0 ? (
            <p className="text-muted-foreground px-2 py-3 text-center text-sm">
              <Trans>No tags yet. Add one below.</Trans>
            </p>
          ) : null}
          {tags.map((tag, index) => (
            <TagImportRow
              key={tag.rowKey}
              tag={tag}
              index={index}
              isNew={newTagKeys?.has(tag.rowKey) ?? false}
              disabled={disabled}
              hasImportError={invalidIndexes.has(index)}
              nameCounts={nameCounts}
              onUpdate={onUpdate}
              onRemove={onRemove}
            />
          ))}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-muted-foreground w-full justify-start"
            disabled={disabled || !canAdd}
            icon={<Plus className="h-4 w-4" />}
            text={t`Add tag`}
            onClick={onAdd}
          />
        </div>
      </div>
    </div>
  );
}
