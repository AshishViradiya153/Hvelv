"use client";

import { useEffect, useMemo, useRef } from "react";
import { useLingui } from "@lingui/react/macro";
import { useFieldArray, useFormContext, useWatch } from "react-hook-form";

import { translateOptions } from "@hvelv/shared/lib/i18n/msgTr";
import { Button } from "@hvelv/ui/components/button";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@hvelv/ui/components/form";
import { Plus, Trash2 } from "@hvelv/ui/components/icons";
import { InfoIcon } from "@hvelv/ui/components/infoIcon";
import { Input } from "@hvelv/ui/components/input";
import {
  ResizableSheetContent,
  Sheet,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@hvelv/ui/components/sheet";
import { Switch } from "@hvelv/ui/components/switch";
import { TagMultiSelect } from "@hvelv/ui/components/tagMultiSelect";

import { DropdownSelect } from "@/components/common/forms/DropdownSelect";
import { SheetBody, SheetFooterSplit } from "@/components/common/SheetLayout";
import type { LinkSettingsValues } from "@/features/links/components/schemas/linkSettingsSchema";
import {
  generateIdentifier,
  otherIdentifiers,
} from "@/features/links/shared/utils/customFieldIdentifier.ts";
import type { CustomFieldInput } from "@/features/links/shared/utils/linkUtils.ts";

import { CUSTOM_FIELD_TYPE_OPTIONS } from "../form/linkPresetFormOptions";

const MAX_CUSTOM_FIELDS = 3;

function OptionsInputField({ fieldIndex }: { fieldIndex: number }) {
  const { t } = useLingui();
  const { control } = useFormContext<LinkSettingsValues>();

  return (
    <FormField
      control={control}
      name={`customFields.${fieldIndex}.options`}
      render={({ field }) => {
        const options = field.value ?? [];
        const tagOptions = options.map((option) => ({
          id: option,
          name: option,
        }));

        return (
          <FormItem>
            <FormLabel>
              <div className="flex items-center gap-2">
                <span>{t`Options`}</span>
                <InfoIcon
                  content={t`Add choices viewers can pick from. Search or type to create new options.`}
                  size={14}
                />
              </div>
            </FormLabel>
            <FormControl>
              <TagMultiSelect
                options={tagOptions}
                value={options}
                showColor={false}
                placeholder={t`Add options...`}
                searchPlaceholder={t`Search or add options...`}
                noTagsFoundLabel={t`No options found.`}
                noTagsYetLabel={t`No options yet.`}
                noTagsYetHint={t`Type a name above or choose Create option.`}
                createTagLabel={t`Create option`}
                creatingLabel={t`Creating`}
                createTagWithNameLabel={(name) => t`Create "${name}"`}
                onValueChange={field.onChange}
                onCreateTag={async (name) => {
                  const trimmed = name.trim();
                  if (
                    !trimmed ||
                    options.some(
                      (option) =>
                        option.toLowerCase() === trimmed.toLowerCase(),
                    )
                  ) {
                    return null;
                  }
                  return { id: trimmed, name: trimmed };
                }}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        );
      }}
    />
  );
}

interface CustomFieldsSidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

export function CustomFieldsSidebar({
  isOpen,
  onClose,
}: CustomFieldsSidebarProps) {
  const { t } = useLingui();
  const customFieldTypeOptions = useMemo(
    () => translateOptions(CUSTOM_FIELD_TYPE_OPTIONS, t),
    [t],
  );
  const { control, setValue, getValues } = useFormContext<LinkSettingsValues>();
  const watchedFields = useWatch({ control, name: "customFields" });

  const snapshotRef = useRef<CustomFieldInput[] | null>(null);
  useEffect(() => {
    if (!isOpen) return;
    const current = getValues("customFields");
    snapshotRef.current = current ? structuredClone(current) : [];
  }, [isOpen, getValues]);

  const handleCancel = () => {
    if (snapshotRef.current) {
      setValue("customFields", snapshotRef.current, {
        shouldValidate: false,
      });
    }
    onClose();
  };

  const { fields, append, remove } = useFieldArray({
    control,
    name: "customFields",
  });
  const fieldsCount = fields.length;
  const addFieldButtonLabel = t`Add Field (${fieldsCount}/${MAX_CUSTOM_FIELDS})`;

  useEffect(() => {
    const allFields = getValues("customFields");
    allFields?.forEach((field, index) => {
      if (field.identifier.trim()) return;
      setValue(
        `customFields.${index}.identifier`,
        generateIdentifier(
          field.label,
          index,
          otherIdentifiers(allFields, index),
        ),
      );
    });
  }, [fields.length, getValues, setValue]);

  const handleAddField = () => {
    if (fields.length >= MAX_CUSTOM_FIELDS) {
      return;
    }
    const newIndex = fields.length;
    const newField: CustomFieldInput = {
      type: "SHORT_TEXT",
      identifier: `field_${newIndex}`,
      label: "",
      placeholder: "",
      required: false,
      options: [],
    };
    append(newField);
  };

  return (
    <Sheet open={isOpen} onOpenChange={onClose}>
      <ResizableSheetContent
        side="right"
        storageKey="custom-fields-sheet-width"
        defaultWidth={448}
        minWidth={360}
        className="flex w-full flex-col gap-0"
      >
        <SheetHeader>
          <SheetTitle>{t`Custom Fields`}</SheetTitle>
          <SheetDescription>
            {t`Add up to ${MAX_CUSTOM_FIELDS} custom fields that viewers must fill out before accessing the content`}
          </SheetDescription>
        </SheetHeader>
        <SheetBody>
          {fields.length === 0 && (
            <div className="text-muted-foreground py-8 text-center text-sm">
              {t`No custom fields added yet. Click "Add Field" to get started.`}
            </div>
          )}

          {fields.map((field, index) => {
            const fieldNumber = index + 1;
            return (
              <div
                key={field.id}
                className="bg-muted space-y-4 rounded-lg border p-4"
              >
                <div className="flex items-center justify-between">
                  <h4 className="text-foreground text-sm font-medium">
                    {t`Field ${fieldNumber}`}
                  </h4>
                  <Button
                    type="button"
                    variant="ghost-destructive-subtle"
                    onClick={() => remove(index)}
                    icon={<Trash2 className="h-3.5 w-3.5" />}
                    tooltip={t`Remove field`}
                    aria-label={t`Remove field`}
                  />
                </div>

                <FormField
                  control={control}
                  name={`customFields.${index}.type`}
                  render={({ field: typeField }) => (
                    <FormItem>
                      <FormLabel>
                        <div className="flex items-center gap-2">
                          <span>{t`Field Type`}</span>
                          <InfoIcon
                            content={t`The type of input field to display`}
                            size={14}
                          />
                        </div>
                      </FormLabel>
                      <FormControl>
                        <DropdownSelect
                          value={typeField.value || "SHORT_TEXT"}
                          placeholder={t`Select field type`}
                          options={customFieldTypeOptions.map((option) => ({
                            value: option.value,
                            label: option.label,
                          }))}
                          onValueChange={(value) => {
                            if (!value) return;
                            typeField.onChange(value);
                            if (
                              value !== "SELECT" &&
                              value !== "MULTI_SELECT"
                            ) {
                              setValue(`customFields.${index}.options`, []);
                            }
                          }}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={control}
                  name={`customFields.${index}.label`}
                  render={({ field: labelField }) => (
                    <FormItem>
                      <FormLabel>
                        <div className="flex items-center gap-2">
                          <span>{t`Label`}</span>
                          <InfoIcon
                            content={t`The label displayed to users`}
                            size={14}
                          />
                        </div>
                      </FormLabel>
                      <FormControl>
                        <Input
                          placeholder={t`e.g., Full Name, Company, Email`}
                          value={labelField.value || ""}
                          onChange={(e) => {
                            labelField.onChange(e.target.value);
                            setValue(
                              `customFields.${index}.identifier`,
                              generateIdentifier(
                                e.target.value,
                                index,
                                otherIdentifiers(
                                  getValues("customFields"),
                                  index,
                                ),
                              ),
                            );
                          }}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={control}
                  name={`customFields.${index}.placeholder`}
                  render={({ field: placeholderField }) => (
                    <FormItem>
                      <FormLabel>
                        <div className="flex items-center gap-2">
                          <span>{t`Placeholder`}</span>
                          <InfoIcon
                            content={t`Placeholder text shown in the input field`}
                            size={14}
                          />
                        </div>
                      </FormLabel>
                      <FormControl>
                        <Input
                          placeholder={t`e.g., Enter your name`}
                          value={placeholderField.value || ""}
                          onChange={placeholderField.onChange}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {(() => {
                  const type = watchedFields?.[index]?.type;
                  return type === "SELECT" || type === "MULTI_SELECT" ? (
                    <OptionsInputField fieldIndex={index} />
                  ) : null;
                })()}

                <FormField
                  control={control}
                  name={`customFields.${index}.required`}
                  render={({ field: requiredField }) => (
                    <FormItem>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <FormLabel className="mb-0!">{t`Required`}</FormLabel>
                          <InfoIcon
                            content={t`Whether this field must be filled out`}
                            size={14}
                          />
                        </div>
                        <FormControl>
                          <Switch
                            checked={requiredField.value ?? false}
                            onCheckedChange={requiredField.onChange}
                          />
                        </FormControl>
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            );
          })}

          {fields.length < MAX_CUSTOM_FIELDS && (
            <Button
              type="button"
              variant="outline"
              onClick={handleAddField}
              className="w-full"
              icon={<Plus className="h-4 w-4" />}
              text={addFieldButtonLabel}
            />
          )}

          {fields.length >= MAX_CUSTOM_FIELDS && (
            <p className="text-muted-foreground text-center text-xs">
              {t`Maximum ${MAX_CUSTOM_FIELDS} custom fields allowed`}
            </p>
          )}
        </SheetBody>
        <SheetFooter>
          <SheetFooterSplit
            start={
              <Button
                type="button"
                variant="outline"
                onClick={handleCancel}
                text={t`Cancel`}
              />
            }
            end={<Button type="button" onClick={onClose} text={t`Save`} />}
          />
        </SheetFooter>
      </ResizableSheetContent>
    </Sheet>
  );
}
