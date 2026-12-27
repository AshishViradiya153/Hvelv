"use client";

import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { getAssetToken } from "@/lib/tracking/syncViewAssetCookie";

import type { CustomField } from "./types";

interface CustomFieldsFormArgs {
  customFields: CustomField[];
  viewId: string;
  assetToken?: string | null | undefined;
  linkId: string;
  onComplete: () => void;
  onCancel?: (() => void) | undefined;
}

export function useCustomFieldsForm({
  customFields,
  viewId,
  assetToken,
  linkId,
  onComplete,
  onCancel,
}: CustomFieldsFormArgs) {
  const { t } = useLingui();
  const [currentFieldIndex, setCurrentFieldIndex] = useState(0);
  const [responses, setResponses] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);

  const currentField = useMemo(
    () => customFields[currentFieldIndex],
    [customFields, currentFieldIndex],
  );
  const isFirstField = currentFieldIndex === 0;
  const isLastField = currentFieldIndex === customFields.length - 1;
  const totalFields = customFields.length;

  const completeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (completeTimerRef.current !== null) {
        clearTimeout(completeTimerRef.current);
      }
    },
    [],
  );

  const handleResponseChange = useCallback(
    (identifier: string, value: string) => {
      setResponses((prev) => ({
        ...prev,
        [identifier]: value,
      }));
    },
    [],
  );

  const validateField = useCallback(
    (field: CustomField, response: string): boolean => {
      const trimmedResponse = response.trim() || "";
      if (field.required && !trimmedResponse) {
        return false;
      }
      return true;
    },
    [],
  );

  const handleSubmit = useCallback(async () => {
    for (let i = 0; i < customFields.length; i++) {
      const field = customFields[i];
      if (!field) continue;
      const response = responses[field.identifier] || "";
      if (!validateField(field, response)) {
        setCurrentFieldIndex(i);
        const fieldLabel = field.label;
        toast.error(t`${fieldLabel} is required`);
        return;
      }
    }

    // The prop is the SSR token, which expires; submit with the live reminted
    // one so a long-open form still authenticates.
    const liveAssetToken = getAssetToken(linkId) ?? assetToken;
    if (!liveAssetToken) {
      toast.error(t`Unable to submit responses`);
      return;
    }

    setIsSubmitting(true);

    const responseList = customFields.map((field) => ({
      identifier: field.identifier,
      label: field.label,
      response: responses[field.identifier]?.trim() || "",
    }));

    const submitPromise = fetch(`/api/view/${linkId}/custom-fields/response`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        viewId,
        assetToken: liveAssetToken,
        responses: responseList,
      }),
    })
      .then(async (response) => {
        if (!response.ok) {
          let message = t`Failed to save responses`;
          try {
            const body: unknown = await response.json().catch(() => null);
            const { readRestErrorBody } =
              await import("@/lib/api/clientErrors");
            message = readRestErrorBody(body, response.status, message).message;
          } catch {
            // Keep the generic message.
          }
          throw new Error(message);
        }
        const data: unknown = await response.json();
        return data;
      })
      .then(() => {
        setIsSubmitted(true);
        if (completeTimerRef.current !== null) {
          clearTimeout(completeTimerRef.current);
        }
        completeTimerRef.current = setTimeout(() => {
          onComplete();
        }, 2000);
      })
      .finally(() => {
        setIsSubmitting(false);
      });

    toast.promise(submitPromise, {
      loading: t`Saving your responses...`,
      success: t`Responses saved successfully`,
      error: (error) => {
        console.error("Error saving custom field responses:", error);
        return error instanceof Error
          ? error.message
          : t`Failed to save responses. Please try again.`;
      },
    });
  }, [
    customFields,
    responses,
    viewId,
    assetToken,
    linkId,
    onComplete,
    validateField,
    t,
  ]);

  const handleNext = useCallback(() => {
    if (isLastField) {
      void handleSubmit();
    } else {
      setCurrentFieldIndex((prev) => prev + 1);
    }
  }, [isLastField, handleSubmit]);

  const handlePrevious = useCallback(() => {
    if (!isFirstField) {
      setCurrentFieldIndex((prev) => prev - 1);
    }
  }, [isFirstField]);

  const validateCurrentField = useCallback(() => {
    if (!currentField) return false;
    const currentResponse = responses[currentField.identifier] || "";
    if (!validateField(currentField, currentResponse)) {
      const fieldLabel = currentField.label;
      toast.error(t`${fieldLabel} is required`);
      return false;
    }
    return true;
  }, [currentField, responses, validateField, t]);

  const onGlobalKeyDown = useEffectEvent((e: KeyboardEvent) => {
    if (isSubmitting) return;

    if (e.key === "Escape" && onCancel) {
      onCancel();
    } else if (e.key === "Enter" && e.ctrlKey) {
      if (isLastField && validateCurrentField()) {
        void handleSubmit();
      }
    }
  });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      onGlobalKeyDown(e);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  return {
    currentFieldIndex,
    currentField,
    isFirstField,
    isLastField,
    totalFields,
    responses,
    isSubmitting,
    isSubmitted,
    handleResponseChange,
    handleNext,
    handlePrevious,
    validateCurrentField,
  };
}
