"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogSection,
  DialogTitle,
} from "@hvelv/ui/components/dialog";
import { Input } from "@hvelv/ui/components/input";
import { Label } from "@hvelv/ui/components/label";

import { DuplicateSummary } from "./DuplicateSummary";
import { IncludeModeSelect } from "./IncludeModeSelect";
import { IncludeOptionField } from "./IncludeOptionField";
import {
  useDuplicateDataroomDialog,
  type DuplicateRoomProps,
} from "./useDuplicateDataroomDialog";

export function DuplicateDataroomDialog({
  sourceName,
  ...props
}: DuplicateRoomProps) {
  const { t } = useLingui();
  const dialog = useDuplicateDataroomDialog({ ...props, sourceName });

  return (
    <>
      <Dialog open onOpenChange={dialog.handleOpenChange}>
        <DialogContent
          size="large"
          className="flex max-h-[min(90dvh,36rem)] flex-col gap-0 overflow-hidden"
          aria-describedby={undefined}
        >
          <DialogHeader>
            <DialogTitle className="font-medium">
              <Trans>Duplicate dataroom</Trans>
            </DialogTitle>
            <DialogDescription className="sr-only">
              <Trans>
                Choose a name and what to copy from {sourceName} into a new
                dataroom.
              </Trans>
            </DialogDescription>
          </DialogHeader>

          <DialogSection className="min-h-0 flex-1 space-y-5 overflow-y-auto">
            <DuplicateSummary sourceName={sourceName} />

            <section className="space-y-2">
              <Label htmlFor="duplicate-room-name">
                <Trans>New dataroom name</Trans>
              </Label>
              <Input
                id="duplicate-room-name"
                value={dialog.name}
                onChange={(e) => dialog.setName(e.target.value)}
                disabled={dialog.busy}
                autoFocus
              />
            </section>

            <section className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-foreground text-sm font-medium">
                  <Trans>Include</Trans>
                </h3>
                <IncludeModeSelect
                  value={dialog.includeMode}
                  labels={dialog.modeLabels}
                  disabled={dialog.busy}
                  onChange={dialog.applyIncludeMode}
                />
              </div>

              <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                {dialog.includeOptions.map((opt) => (
                  <IncludeOptionField
                    key={opt.key}
                    option={opt}
                    checked={dialog.include[opt.key]}
                    disabled={dialog.busy || opt.disabled}
                    onToggle={(next) => dialog.handleToggleInclude(opt, next)}
                  />
                ))}
              </div>
            </section>
          </DialogSection>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => dialog.handleOpenChange(false)}
              disabled={dialog.busy}
              text={t`Cancel`}
            />
            <Button
              type="button"
              size="sm"
              onClick={dialog.handleDuplicate}
              disabled={!dialog.canSubmit}
              loading={dialog.busy}
              text={t`Duplicate`}
            />
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {dialog.limitDialog}
    </>
  );
}
