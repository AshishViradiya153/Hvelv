"use client";

import { useCallback, useEffect, useRef } from "react";
import type { UseFormReturn } from "react-hook-form";

import { stableStringify } from "@/lib/utils/stableStringify";

import type { LinkValues } from "../types/CreateLinkSheet.defaults";

interface FormChangeDetectionProps {
  form: UseFormReturn<LinkValues>;
  isOpen: boolean;
  getExtraValues?: (() => Record<string, unknown>) | undefined;
}

export function useFormChangeDetection({
  form,
  isOpen,
  getExtraValues,
}: FormChangeDetectionProps) {
  const initialRef = useRef<{
    form: LinkValues;
    extra: Record<string, unknown>;
  } | null>(null);

  const updateInitialValues = useCallback(() => {
    initialRef.current = {
      form: form.getValues(),
      extra: getExtraValues?.() ?? {},
    };
  }, [form, getExtraValues]);

  const resetInitialValues = useCallback(() => {
    initialRef.current = null;
  }, []);

  useEffect(() => {
    if (!isOpen) {
      initialRef.current = null;
    }
  }, [isOpen]);

  const hasChanges = useCallback(() => {
    if (!initialRef.current) return false;
    const currentForm = form.getValues();
    const initialForm = initialRef.current.form;
    const currentExtra = getExtraValues?.() ?? {};
    const initialExtra = initialRef.current.extra;

    // Deterministic order for equality checks; elements may be objects.
    const compareCanonical = (left: unknown, right: unknown): number => {
      const a = stableStringify(left);
      const b = stableStringify(right);
      return a < b ? -1 : a > b ? 1 : 0;
    };

    const normalize = (value: unknown): unknown => {
      if (value === undefined || value === null || value === "") {
        return undefined;
      }
      if (Array.isArray(value)) {
        return value.length === 0
          ? undefined
          : (value as unknown[]).toSorted(compareCanonical);
      }
      if (typeof value === "object") {
        const normalized: Record<string, unknown> = {};
        for (const [key, entryValue] of Object.entries(value)) {
          const normalizedVal = normalize(entryValue);
          if (normalizedVal !== undefined) {
            normalized[key] = normalizedVal;
          }
        }
        return Object.keys(normalized).length === 0 ? undefined : normalized;
      }
      return value;
    };

    const normalizedCurrent = normalize({
      form: currentForm,
      extra: currentExtra,
    });
    const normalizedInitial = normalize({
      form: initialForm,
      extra: initialExtra,
    });

    return (
      JSON.stringify(normalizedCurrent) !== JSON.stringify(normalizedInitial)
    );
  }, [form, getExtraValues]);

  return {
    hasChanges,
    updateInitialValues,
    resetInitialValues,
  };
}
