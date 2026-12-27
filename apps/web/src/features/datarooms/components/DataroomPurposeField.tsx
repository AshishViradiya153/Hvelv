"use client";

import { useMemo, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import type { UseFormReturn } from "react-hook-form";

import { CommandInput } from "@hvelv/ui/components/commandInput";
import { DropdownButton } from "@hvelv/ui/components/dropdownButton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@hvelv/ui/components/dropdownMenu";
import { Check, ChevronLeft, ChevronsUpDown } from "@hvelv/ui/components/icons";
import { Input } from "@hvelv/ui/components/input";
import { Label } from "@hvelv/ui/components/label";
import { InfoTooltip } from "@hvelv/ui/components/tooltip";
import { cn } from "@hvelv/ui/lib/utils";

import {
  DATA_ROOM_PURPOSES,
  FLATTENED_PURPOSE_OPTIONS,
  getDataRoomPurposeTypes,
  isCustomDataRoomPurposeType,
} from "@/lib/constants/orgTypes";
import type { DataroomValues } from "@/lib/schemas/dataroomSchema";
import { ErrorMessage, FormField } from "@/lib/schemas/organizationFormFields";

interface DataroomPurposeFieldProps {
  form: UseFormReturn<DataroomValues>;
  purpose: string;
  purposeType: string;
  labels: {
    purposeLabel: string;
    purposeTooltip: string;
    purposePlaceholder: string;
    customPurposeLabel: string;
    customPurposePlaceholder: string;
  };
}

export function DataroomPurposeField({
  form,
  purpose,
  purposeType,
  labels,
}: DataroomPurposeFieldProps) {
  const { t } = useLingui();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [drillPurpose, setDrillPurpose] = useState<string | null>(null);

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) {
      setDrillPurpose(purpose || null);
      setQuery("");
    } else {
      setQuery("");
    }
  };

  const showCustom = purposeType
    ? isCustomDataRoomPurposeType(purposeType)
    : false;

  const selectedOption = useMemo(() => {
    if (purposeType) {
      return FLATTENED_PURPOSE_OPTIONS.find(
        (flattenedPurposeOption) =>
          flattenedPurposeOption.value === purposeType,
      );
    }
    if (purpose) {
      const p = DATA_ROOM_PURPOSES.find((x) => x.value === purpose);
      return p ? { label: p.label, value: p.value } : undefined;
    }
    return undefined;
  }, [purpose, purposeType]);

  const triggerLabel = selectedOption?.label ?? null;

  const viewOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q) {
      return FLATTENED_PURPOSE_OPTIONS.filter((flattenedPurposeOption) => {
        return (
          flattenedPurposeOption.label.toLowerCase().includes(q) ||
          flattenedPurposeOption.value.toLowerCase().includes(q) ||
          flattenedPurposeOption.purposeLabel.toLowerCase().includes(q) ||
          flattenedPurposeOption.typeLabel.toLowerCase().includes(q)
        );
      }).map((o) => ({
        value: o.value,
        label: o.label,
        isType: true,
        purposeValue: o.purposeValue,
      }));
    }

    if (drillPurpose) {
      const types = getDataRoomPurposeTypes(drillPurpose);
      return types.map((t) => ({
        value: t.value,
        label: t.label,
        isType: true,
        purposeValue: drillPurpose,
      }));
    }

    return DATA_ROOM_PURPOSES.map((dataRoomPurpose) => ({
      value: dataRoomPurpose.value,
      label: dataRoomPurpose.label,
      isType: false,
      purposeValue: dataRoomPurpose.value,
    }));
  }, [drillPurpose, query]);

  const handleSelect = (
    value: string,
    isType: boolean,
    purposeValue: string,
  ) => {
    if (!isType) {
      setDrillPurpose(value);
      setQuery("");
      form.setValue("purpose", value, {
        shouldDirty: true,
        shouldValidate: true,
      });
      form.setValue("purposeType", "", {
        shouldDirty: true,
        shouldValidate: true,
      });
      form.setValue("customPurpose", "", {
        shouldDirty: true,
        shouldValidate: false,
      });
      return;
    }
    form.setValue("purpose", purposeValue, {
      shouldDirty: true,
      shouldValidate: true,
    });
    form.setValue("purposeType", value, {
      shouldDirty: true,
      shouldValidate: true,
    });
    if (!isCustomDataRoomPurposeType(value)) {
      form.setValue("customPurpose", "", {
        shouldDirty: true,
        shouldValidate: false,
      });
    }
    setOpen(false);
    setQuery("");
    setDrillPurpose(null);
  };

  const handleBack = () => {
    setDrillPurpose(null);
    setQuery("");
  };

  return (
    <>
      <FormField>
        <div className="flex items-center justify-between">
          <Label htmlFor="dataroom-purpose-smart">{labels.purposeLabel}</Label>
          <InfoTooltip content={labels.purposeTooltip} />
        </div>

        <DropdownMenu open={open} onOpenChange={handleOpenChange}>
          <DropdownMenuTrigger asChild>
            <DropdownButton
              aria-label={triggerLabel ?? labels.purposePlaceholder}
              aria-haspopup="dialog"
              className="w-full justify-between"
            >
              <div className="flex min-w-0 items-center gap-2 pl-1.5">
                <span className="min-w-0 truncate text-sm">
                  {triggerLabel ?? labels.purposePlaceholder}
                </span>
              </div>
              <ChevronsUpDown className="text-muted-foreground h-3 w-3 shrink-0" />
            </DropdownButton>
          </DropdownMenuTrigger>

          <DropdownMenuContent
            align="start"
            className="flex max-h-72 w-(--radix-dropdown-menu-trigger-width) flex-col overflow-hidden p-0"
          >
            <div className="bg-popover shrink-0 border-b p-1">
              <CommandInput
                placeholder={
                  drillPurpose ? t`Search types…` : t`Search purposes…`
                }
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label={t`Search options`}
                onKeyDown={(e) => e.stopPropagation()}
              />
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-1">
              <DropdownMenuGroup>
                {drillPurpose && !query && (
                  <>
                    <div className="text-muted-foreground px-2 py-1 text-xs font-semibold">
                      {
                        DATA_ROOM_PURPOSES.find(
                          (dataRoomPurpose) =>
                            dataRoomPurpose.value === drillPurpose,
                        )?.label
                      }
                    </div>
                    <DropdownMenuItem
                      className="flex w-full cursor-pointer items-center gap-2 px-2 py-1 text-xs font-medium"
                      onSelect={(e) => {
                        e.preventDefault();
                        handleBack();
                      }}
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      {t`Back to purposes`}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                  </>
                )}

                {viewOptions.length === 0 ? (
                  <div className="text-muted-foreground px-2 py-1.5 text-center text-xs">
                    {t`No results`}
                  </div>
                ) : (
                  viewOptions.map((opt) => {
                    const optLabel = opt.label;
                    const selectLabel = t`Select: ${optLabel}`;
                    return (
                      <DropdownMenuItem
                        key={opt.value}
                        className={cn(
                          "flex w-full cursor-pointer items-center justify-between gap-2 px-2 py-1 text-xs",
                          "data-highlighted:bg-accent data-highlighted:text-accent-foreground",
                        )}
                        onSelect={(e) => {
                          if (!opt.isType) e.preventDefault();
                          handleSelect(opt.value, opt.isType, opt.purposeValue);
                        }}
                        aria-label={selectLabel}
                      >
                        <span className="truncate">{optLabel}</span>
                        <div className="flex items-center gap-2">
                          {opt.isType && purposeType === opt.value && (
                            <Check className="h-4 w-4" />
                          )}
                          {!opt.isType &&
                            purpose === opt.value &&
                            !purposeType && (
                              <Check className="h-4 w-4 opacity-50" />
                            )}
                          {!opt.isType && (
                            <ChevronLeft className="h-3 w-3 rotate-180 opacity-40" />
                          )}
                        </div>
                      </DropdownMenuItem>
                    );
                  })
                )}
              </DropdownMenuGroup>
            </div>
          </DropdownMenuContent>
        </DropdownMenu>

        <ErrorMessage
          error={
            form.formState.errors.purpose?.message ||
            form.formState.errors.purposeType?.message
          }
        />
      </FormField>

      {showCustom ? (
        <FormField>
          <Label htmlFor="custom-purpose">{labels.customPurposeLabel}</Label>
          <Input
            id="custom-purpose"
            placeholder={labels.customPurposePlaceholder}
            {...form.register("customPurpose")}
          />
          <ErrorMessage error={form.formState.errors.customPurpose?.message} />
        </FormField>
      ) : null}
    </>
  );
}
