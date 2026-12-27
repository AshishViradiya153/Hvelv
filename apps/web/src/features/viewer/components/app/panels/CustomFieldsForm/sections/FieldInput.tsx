"use client";

import { useCallback } from "react";
import { useLingui } from "@lingui/react/macro";

import { Input } from "@hvelv/ui/components/input";
import { TagMultiSelect } from "@hvelv/ui/components/tagMultiSelect";
import { Textarea } from "@hvelv/ui/components/textarea";

import { DropdownSelect } from "@/components/common/forms/DropdownSelect";

import type { CustomField } from "../types";

interface FieldInputProps {
  field: CustomField;
  value: string;
  onChange: (value: string) => void;
}

export function FieldInput({ field, value, onChange }: FieldInputProps) {
  const { t } = useLingui();

  const parseMultiSelectOptions = useCallback((response: string): string[] => {
    return response
      ? response
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      : [];
  }, []);

  switch (field.type) {
    case "SHORT_TEXT":
      return (
        <Input
          placeholder={field.placeholder || t`Enter your answer`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full"
          autoFocus
        />
      );

    case "LONG_TEXT":
      return (
        <Textarea
          placeholder={field.placeholder || t`Enter your answer`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="min-h-[120px] w-full"
          autoFocus
        />
      );

    case "NUMBER":
      return (
        <Input
          type="number"
          placeholder={field.placeholder || t`Enter a number`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full"
          autoFocus
        />
      );

    case "PHONE_NUMBER":
      return (
        <Input
          type="tel"
          placeholder={field.placeholder || t`Enter phone number`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full"
          autoFocus
        />
      );

    case "URL":
      return (
        <Input
          type="url"
          placeholder={field.placeholder || t`Enter URL`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full"
          autoFocus
        />
      );

    case "CHECKBOX":
      return (
        <div className="flex items-center gap-2">
          <input
            type="checkbox"
            id={field.identifier}
            checked={value === "true" || value === "on"}
            onChange={(e) => onChange(e.target.checked ? "true" : "false")}
            className="border-border h-4 w-4 rounded"
          />
          <label
            htmlFor={field.identifier}
            className="text-muted-foreground text-sm"
          >
            {field.placeholder || t`Check to confirm`}
          </label>
        </div>
      );

    case "SELECT":
      return (
        <DropdownSelect
          value={value || null}
          placeholder={field.placeholder || t`Select an option`}
          options={
            field.options?.map((option) => ({
              value: option,
              label: option,
            })) ?? []
          }
          onValueChange={(selectedValue) => {
            onChange(selectedValue ?? "");
          }}
        />
      );

    case "MULTI_SELECT": {
      const selectedOptions = parseMultiSelectOptions(value);
      const optionItems =
        field.options?.map((option) => ({
          id: option,
          name: option,
        })) ?? [];

      return (
        <TagMultiSelect
          options={optionItems}
          value={selectedOptions}
          showColor={false}
          placeholder={field.placeholder || t`Select options (optional)`}
          searchPlaceholder={t`Search options…`}
          noTagsFoundLabel={t`No options found.`}
          onValueChange={(selected) => {
            onChange(selected.length > 0 ? selected.join(", ") : "");
          }}
        />
      );
    }

    default:
      return (
        <Input
          placeholder={field.placeholder || t`Enter your answer`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full"
          autoFocus
        />
      );
  }
}
