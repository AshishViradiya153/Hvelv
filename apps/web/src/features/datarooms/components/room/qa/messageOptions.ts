import { msg } from "@lingui/core/macro";

export const QA_STATUS_OPTIONS = [
  { label: msg`Open`, value: "OPEN" as const, variant: "info" as const },
  {
    label: msg`In Progress`,
    value: "IN_PROGRESS" as const,
    variant: "warning" as const,
  },
  {
    label: msg`Answered`,
    value: "ANSWERED" as const,
    variant: "success" as const,
  },
  { label: msg`Closed`, value: "CLOSED" as const, variant: "neutral" as const },
] as const;

export const QA_STATUS_VARIANTS = {
  OPEN: "info",
  IN_PROGRESS: "warning",
  ANSWERED: "success",
  CLOSED: "neutral",
} as const;

export const QA_PRIORITY_OPTIONS = [
  { label: msg`Low`, value: "LOW" as const, variant: "neutral" as const },
  { label: msg`Normal`, value: "NORMAL" as const, variant: "info" as const },
  { label: msg`High`, value: "HIGH" as const, variant: "caution" as const },
  {
    label: msg`Urgent`,
    value: "URGENT" as const,
    variant: "destructive" as const,
  },
] as const;

export const QA_VALIDATION_MESSAGES = {
  ANSWER_REQUIRED_DRAFT: msg`Answer is required for draft`,
  ANSWER_REQUIRED: msg`Answer is required`,
} as const;
