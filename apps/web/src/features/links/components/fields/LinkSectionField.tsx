"use client";

import { useState } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { Button } from "@hvelv/ui/components/button";
import { InfoIcon } from "@hvelv/ui/components/infoIcon";
import { Input } from "@hvelv/ui/components/input";
import { Label } from "@hvelv/ui/components/label";
import { Switch } from "@hvelv/ui/components/switch";
import { TagMultiSelect } from "@hvelv/ui/components/tagMultiSelect";
import { cn } from "@hvelv/ui/lib/utils";

import type { LinkSectionOption } from "@/features/links/components/hooks/useLinkSections";

type LinkSectionFieldProps = {
  options: LinkSectionOption[];
  totalSections: number;
  value: string[];
  onChange: (sectionIds: string[]) => void;
  onCreateSection: (
    name: string,
  ) => Promise<
    | { ok: true; section: LinkSectionOption }
    | { ok: false; error?: string | undefined }
  >;
  disabled?: boolean | undefined;
  loading?: boolean | undefined;
  loadError?: string | null | undefined;
  className?: string | undefined;
};

export function LinkSectionField({
  options,
  totalSections,
  value,
  onChange,
  onCreateSection,
  disabled,
  loading,
  loadError,
  className,
}: LinkSectionFieldProps) {
  const { t } = useLingui();
  const [intentOn, setIntentOn] = useState(false);
  const enabled = value.length > 0 || intentOn;

  const [draftName, setDraftName] = useState("");
  const [creating, setCreating] = useState(false);

  const showCreate = enabled && !loading && !loadError && options.length === 0;

  const turnOff = () => {
    setIntentOn(false);
    onChange([]);
  };

  const turnOn = () => {
    setIntentOn(true);
  };

  const handleCreate = async () => {
    const name = draftName.trim();
    if (!name) {
      toast.error(t`Enter a section name`);
      return;
    }
    setCreating(true);
    try {
      const result = await onCreateSection(name);
      if (!result.ok) {
        toast.error(result.error || t`Failed to create section`);
        return;
      }
      setDraftName("");
      setIntentOn(true);
      onChange(
        value.includes(result.section.id)
          ? value
          : [...value, result.section.id],
      );
      toast.success(t`Section created`);
    } catch {
      toast.error(t`Failed to create section`);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className={cn("flex flex-col gap-4", className)}>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <Label htmlFor="dr-connect-tasks" className="text-sm">
              <Trans>Connect tasks</Trans>
            </Label>
            <InfoIcon
              size={14}
              content={t`When on, viewers get a Tasks tab with items from the selected sections. Sections can be shared across links. Tasks in General are not shared until you put them in a section.`}
            />
          </div>
        </div>
        <Switch
          id="dr-connect-tasks"
          checked={enabled}
          disabled={disabled || loading}
          onCheckedChange={(next) => {
            if (next) turnOn();
            else turnOff();
          }}
        />
      </div>
      {enabled ? (
        loadError ? (
          <p className="text-destructive text-sm">{loadError}</p>
        ) : loading ? (
          <p className="text-muted-foreground text-sm">{t`Loading sections…`}</p>
        ) : options.length === 0 ? (
          <div className="flex flex-col gap-3">
            <p className="text-muted-foreground text-sm">
              {totalSections === 0 ? (
                <Trans>
                  No sections yet. Create a named section. Tasks left in General
                  cannot be connected to a link.
                </Trans>
              ) : (
                <Trans>No sections available.</Trans>
              )}
            </p>
            {showCreate && !disabled ? (
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Input
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  placeholder={t`Section name`}
                  disabled={creating}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleCreate();
                    }
                  }}
                />
                <Button
                  type="button"
                  variant="secondary"
                  disabled={creating || !draftName.trim()}
                  onClick={() => void handleCreate()}
                  text={creating ? t`Creating…` : t`Create section`}
                />
              </div>
            ) : null}
          </div>
        ) : (
          <div className="grid gap-2">
            <Label className="text-sm">
              <Trans>Sections</Trans>
            </Label>
            <TagMultiSelect
              options={options}
              value={value}
              onValueChange={(next) => {
                setIntentOn(true);
                onChange(next);
              }}
              disabled={disabled}
              showColor={false}
              placeholder={t`Select sections`}
              searchPlaceholder={t`Search sections…`}
              noTagsFoundLabel={t`No sections found.`}
              noTagsYetLabel={t`No sections yet.`}
              onCreateTag={async (name) => {
                const result = await onCreateSection(name);
                if (!result.ok) {
                  toast.error(result.error || t`Failed to create section`);
                  return null;
                }
                return result.section;
              }}
              createTagLabel={t`Create section`}
              creatingLabel={t`Creating…`}
              createTagWithNameLabel={(name) => t`Create "${name}"`}
            />
          </div>
        )
      ) : null}
    </div>
  );
}
