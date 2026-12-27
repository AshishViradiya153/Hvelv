"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { Card, CardContent } from "@hvelv/ui/components/card";
import { CardStack } from "@hvelv/ui/components/cardStack";
import { Check, ChevronLeft, ChevronRight } from "@hvelv/ui/components/icons";

import { FieldInput } from "./sections/FieldInput";
import { SuccessCard } from "./sections/SuccessCard";
import type { CustomField } from "./types";
import { useCustomFieldsForm } from "./useCustomFieldsForm";

interface CustomFieldsFormProps {
  customFields: CustomField[];
  viewId: string;
  assetToken?: string | null | undefined;
  linkId: string;
  onComplete: () => void;
  onCancel?: (() => void) | undefined;
}

export function CustomFieldsForm({
  customFields,
  viewId,
  assetToken,
  linkId,
  onComplete,
  onCancel,
}: CustomFieldsFormProps) {
  const { t } = useLingui();

  const {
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
  } = useCustomFieldsForm({
    customFields,
    viewId,
    assetToken,
    linkId,
    onComplete,
    onCancel,
  });

  if (!currentField) {
    return null;
  }

  if (isSubmitted) {
    return <SuccessCard />;
  }

  const questionNumber = currentFieldIndex + 1;

  return (
    <div
      className="flex h-full w-full items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="custom-fields-title"
      aria-describedby="custom-fields-description"
    >
      <CardStack
        currentIndex={currentFieldIndex}
        totalCards={totalFields}
        className="h-full w-full max-w-md"
        cardClassName="w-full"
      >
        <Card className="w-full">
          <CardContent className="p-6">
            <div className="mb-6">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-muted-foreground text-sm">
                  <Trans>
                    Question {questionNumber} of {totalFields}
                  </Trans>
                </span>
              </div>
              <div className="bg-muted h-2 w-full overflow-hidden rounded-full">
                <div
                  className="bg-primary h-full transition-all duration-300"
                  style={{
                    width: `${((currentFieldIndex + 1) / totalFields) * 100}%`,
                  }}
                />
              </div>
            </div>

            <div className="mb-6">
              <h3
                id="custom-fields-title"
                className="text-foreground mb-2 text-lg font-semibold"
              >
                {currentField.label}
                {currentField.required && (
                  <span
                    className="text-destructive ml-1"
                    aria-label={t`required`}
                  >
                    *
                  </span>
                )}
              </h3>
              <div className="mt-4" id="custom-fields-description">
                <FieldInput
                  field={currentField}
                  value={responses[currentField.identifier] || ""}
                  onChange={(value) =>
                    handleResponseChange(currentField.identifier, value)
                  }
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-4">
              <div className="flex-1">
                {onCancel && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={onCancel}
                    disabled={isSubmitting}
                    className="w-full"
                    text={t`Cancel`}
                  />
                )}
              </div>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handlePrevious}
                  disabled={isFirstField || isSubmitting}
                  icon={<ChevronLeft className="h-4 w-4" />}
                  text={t`Previous`}
                />
                <Button
                  type="button"
                  onClick={() => {
                    if (validateCurrentField()) {
                      handleNext();
                    }
                  }}
                  disabled={isSubmitting}
                  icon={
                    isLastField ? (
                      <Check className="h-4 w-4" />
                    ) : (
                      <ChevronRight className="h-4 w-4" />
                    )
                  }
                  text={isLastField ? t`Submit` : t`Next`}
                />
              </div>
            </div>
          </CardContent>
        </Card>
      </CardStack>
    </div>
  );
}

export type { CustomField } from "./types";
