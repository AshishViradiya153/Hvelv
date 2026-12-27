"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@hvelv/ui/components/card";
import { TagMultiSelect } from "@hvelv/ui/components/tagMultiSelect";

import { useOrg } from "@/features/organization";
import { useContentTagAssignment, useTagOptions } from "@/features/tags";
import {
  areTagIdsSetEqual,
  parseTagIdsFromJson,
} from "@/lib/utils/misc/jsonMetadata";
import { orgSettingsUrl } from "@/lib/utils/routes/settingsRoutes";

const TAG_SETTINGS_LINK_CLASS =
  "text-primary hover:text-primary/80 text-xs underline";

interface SettingsTagsSectionProps {
  organizationSlug: string;
  dataroomId: string;
  tags: unknown;
  onAfterSave: () => void | Promise<void>;
}

export function SettingsTagsSection({
  organizationSlug,
  dataroomId,
  tags,
  onAfterSave,
}: SettingsTagsSectionProps) {
  const { t } = useLingui();
  const { organizationId = "" } = useOrg();
  const tagOptions = useTagOptions(organizationSlug, organizationId);
  const { saveTagIdsMany, isPending } = useContentTagAssignment(organizationId);

  const serverTagIds = useMemo(() => parseTagIdsFromJson(tags), [tags]);
  const [draftTagIds, setDraftTagIds] = useState<string[] | null>(null);
  const selectedTagIds = draftTagIds ?? serverTagIds;

  const dirty = useMemo(
    () => !areTagIdsSetEqual(selectedTagIds, serverTagIds),
    [selectedTagIds, serverTagIds],
  );

  const handleSave = useCallback(async () => {
    const result = await saveTagIdsMany(
      [{ contentType: "dataroom", id: dataroomId }],
      selectedTagIds,
    );
    if (!result.success) return;
    setDraftTagIds(null);
    await onAfterSave();
  }, [dataroomId, onAfterSave, saveTagIdsMany, selectedTagIds]);

  const tagsSettingsHref = orgSettingsUrl(organizationSlug, "tags");

  return (
    <Card className="gap-0 p-0!">
      <CardHeader className="flex flex-col gap-0 border-b py-2!">
        <CardTitle className="text-base font-medium">{t`Tags`}</CardTitle>
        <CardDescription className="text-xs">
          {t`Tags are shared across documents, folders, and data rooms. Use them to organize and filter this data room in your library.`}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-y-2 border-b px-6 py-4 last:border-none">
        <div className="flex flex-col gap-2 md:grid md:grid-cols-12">
          <div className="col-span-4 flex flex-col gap-2">
            <span className="text-sm font-medium">{t`Tags`}</span>
          </div>
          <div className="col-span-8 flex flex-col gap-1">
            {tagOptions.length === 0 ? (
              <p className="text-muted-foreground text-xs">
                {t`No tags yet.`}{" "}
                <Link
                  href={tagsSettingsHref}
                  className={TAG_SETTINGS_LINK_CLASS}
                >
                  {t`Create tags`}
                </Link>{" "}
                {t`in organization settings, then assign them here.`}
              </p>
            ) : (
              <>
                <div className="flex items-center justify-end">
                  <Link
                    href={tagsSettingsHref}
                    className={TAG_SETTINGS_LINK_CLASS}
                  >
                    {t`Manage`}
                  </Link>
                </div>
                <TagMultiSelect
                  options={tagOptions}
                  value={selectedTagIds}
                  onValueChange={setDraftTagIds}
                  placeholder={t`Select tags (optional)`}
                  searchPlaceholder={t`Search tags…`}
                  disabled={isPending}
                />
              </>
            )}
          </div>
        </div>
      </CardContent>
      {tagOptions.length > 0 ? (
        <CardFooter className="flex items-center justify-end space-x-2 px-6 py-2">
          <Button
            disabled={!dirty || isPending}
            loading={isPending}
            text={isPending ? t`Saving…` : t`Save changes`}
            onClick={() => void handleSave()}
          />
        </CardFooter>
      ) : null}
    </Card>
  );
}
