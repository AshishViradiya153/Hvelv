"use client";

import * as React from "react";

import {
  MAX_ACCESS_CSV_BYTES,
  parseAccessCsv,
} from "@hvelv/shared/lib/accessCsv";
import {
  formatAccessList,
  parseAccessList,
  parseAccessListText,
  uniqAccessItems,
} from "@hvelv/shared/lib/accessList";
import { Users } from "@hvelv/ui/components/icons";

import {
  PillEmailsComposerCore,
  type PillEmailsComposerCoreHandle,
} from "./pillEmailsComposer";

export interface AccessListComposerProps {
  readonly ref?: React.Ref<AccessListComposerHandle> | undefined;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly placeholder?: string | undefined;
  readonly hint?: React.ReactNode | undefined;
  readonly label?: React.ReactNode | undefined;
  readonly id?: string | undefined;
  readonly disabled?: boolean | undefined;
  readonly autoFocus?: boolean | undefined;
  readonly className?: string | undefined;
  readonly editorAriaLabel?: string | undefined;
}

export type AccessListComposerHandle = {
  commitPending: () => string;
};

export function AccessListComposer({
  value,
  onChange,
  placeholder = "user@example.com or @example.com",
  hint,
  label,
  id,
  disabled = false,
  autoFocus = false,
  className,
  editorAriaLabel = "Access list",
  ref,
}: AccessListComposerProps) {
  const coreRef = React.useRef<PillEmailsComposerCoreHandle | null>(null);

  React.useImperativeHandle(
    ref,
    () => ({
      commitPending() {
        return formatAccessList(
          coreRef.current?.commitPending() ?? parseAccessList(value),
        );
      },
    }),
    [value],
  );

  return (
    <PillEmailsComposerCore
      ref={coreRef}
      values={parseAccessList(value)}
      onChange={(items) => onChange(formatAccessList(items))}
      dedupe={uniqAccessItems}
      parsePending={parseAccessListText}
      parseFile={(text) => parseAccessCsv(text).items}
      fallbackParse={parseAccessListText}
      maxCsvBytes={MAX_ACCESS_CSV_BYTES}
      kind="accessList"
      icon={Users}
      emptyFileMessage="No valid emails or domains found in this file."
      addedNoun="entry"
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
