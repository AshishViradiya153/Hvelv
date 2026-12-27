"use client";

import { Button } from "@hvelv/ui/components/button";
import { X } from "@hvelv/ui/components/icons";
import { Input } from "@hvelv/ui/components/input";

import { DropdownSelect } from "@/components/common/forms/DropdownSelect";

import type { InviteRow } from "./inviteRows";

type InviteRowFieldsProps = {
  row: InviteRow;
  index: number;
  showRemove: boolean;
  disabled: boolean;
  roleOptions: Array<{ value: string; label: string }>;
  emailPlaceholder: string;
  rolePlaceholder: string;
  removeLabel: string;
  onUpdate: (
    id: string,
    updates: Partial<Pick<InviteRow, "email" | "role">>,
  ) => void;
  onRemove: (id: string) => void;
};

export function InviteRowFields({
  row,
  index,
  showRemove,
  disabled,
  roleOptions,
  emailPlaceholder,
  rolePlaceholder,
  removeLabel,
  onUpdate,
  onRemove,
}: InviteRowFieldsProps) {
  return (
    <div className="space-y-1">
      <div className="flex items-start gap-1.5">
        <div className="flex min-w-0 flex-1">
          <Input
            id={index === 0 ? "email" : undefined}
            type="email"
            placeholder={emailPlaceholder}
            value={row.email}
            onChange={(event) =>
              onUpdate(row.id, { email: event.target.value })
            }
            disabled={disabled}
            autoFocus={index === 0}
            className="flex-1 rounded-r-none"
            aria-invalid={Boolean(row.error)}
          />
          <div className="bg-muted border-border flex items-center rounded-r-md border border-l-0">
            <DropdownSelect
              value={row.role}
              placeholder={rolePlaceholder}
              disabled={disabled}
              triggerClassName="h-8.5! w-[120px] rounded-none border-0 shadow-none focus-visible:border-0"
              options={roleOptions}
              onValueChange={(value) => {
                // An empty value resets the row to the organization default role.
                onUpdate(row.id, {
                  role: value === "admin" || value === "member" ? value : "",
                });
              }}
            />
          </div>
        </div>
        {showRemove ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8 shrink-0"
            onClick={() => onRemove(row.id)}
            disabled={disabled}
            tooltip={removeLabel}
            icon={<X className="h-4 w-4" />}
            aria-label={removeLabel}
          />
        ) : null}
      </div>
      {row.error ? (
        <p className="text-destructive text-sm">{row.error}</p>
      ) : null}
    </div>
  );
}
