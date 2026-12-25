"use client";

import * as React from "react";

import {
  MAX_CSV_BYTES,
  parseEmailsCsv,
  parseEmailsText,
} from "@hvelv/shared/lib/parseRecipientCsv";
import { uniqEmails } from "@hvelv/shared/lib/recipientEmails";
import { Mail } from "@hvelv/ui/components/icons";

import {
  PillEmailsComposerCore,
  type PillEmailsComposerCoreHandle,
} from "./pillEmailsComposer";

export interface RecipientComposerProps {
  readonly ref?: React.Ref<RecipientComposerHandle> | undefined;
  readonly value: string[];
  readonly onChange: (emails: string[]) => void;
  readonly placeholder?: string | undefined;
  readonly hint?: React.ReactNode | undefined;
  readonly label?: React.ReactNode | undefined;
  readonly id?: string | undefined;
  readonly disabled?: boolean | undefined;
  readonly autoFocus?: boolean | undefined;
  readonly className?: string | undefined;
  readonly editorAriaLabel?: string | undefined;
}

export type RecipientComposerHandle = {
  commitPending: () => string[];
};

export function RecipientComposer({
  value,
  onChange,
  placeholder = "email@example.com",
  hint,
  label,
  id,
  disabled = false,
  autoFocus = false,
  className,
  editorAriaLabel = "Recipients",
  ref,
}: RecipientComposerProps) {
  const coreRef = React.useRef<PillEmailsComposerCoreHandle | null>(null);

  React.useImperativeHandle(
    ref,
    () => ({
      commitPending() {
        return coreRef.current?.commitPending() ?? value;
      },
    }),
    [value],
  );

  return (
    <PillEmailsComposerCore
      ref={coreRef}
      values={value}
      onChange={onChange}
      dedupe={uniqEmails}
      parsePending={parseEmailsText}
      parseFile={(text) => parseEmailsCsv(text).emails}
      fallbackParse={parseEmailsText}
      maxCsvBytes={MAX_CSV_BYTES}
      kind="email"
      icon={Mail}
      emptyFileMessage="No valid email addresses found in this file."
      addedNoun="email"
      placeholder={placeholder}
      hint={hint}
      label={label}
      id={id}
      disabled={disabled}
      autoFocus={autoFocus}
      className={className}
      editorAriaLabel={editorAriaLabel}
    />
  );
}
