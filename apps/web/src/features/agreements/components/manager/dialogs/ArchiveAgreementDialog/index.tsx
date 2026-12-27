"use client";

import { msg } from "@lingui/core/macro";
import { Plural, Trans } from "@lingui/react/macro";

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
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@hvelv/ui/components/form";
import { AlertTriangle, Archive, Link2 } from "@hvelv/ui/components/icons";
import { RadioGroup, RadioGroupItem } from "@hvelv/ui/components/radioGroup";
import { cn } from "@hvelv/ui/lib/utils";

import { DropdownSelect } from "@/components/common/forms/DropdownSelect";

import { useArchiveAgreementDialog } from "./useArchiveAgreementDialog";

interface ArchiveAgreementDialogProps {
  isOpen: boolean;
  onClose: () => void;
  documentId: string;
  agreementName: string;
  affectedLinksCount: number;
  organizationSlug: string;
  organizationId: string;
  onSuccess?: (() => void) | undefined;
}

export function ArchiveAgreementDialog({
  isOpen,
  onClose,
  documentId,
  agreementName,
  affectedLinksCount,
  organizationSlug,
  organizationId,
  onSuccess,
}: ArchiveAgreementDialogProps) {
  const {
    t,
    isArchiving,
    availableAgreements,
    form,
    agreementSearch,
    setAgreementSearch,
    selectedAction,
    handleArchive,
    handleClose,
  } = useArchiveAgreementDialog({
    isOpen,
    onClose,
    documentId,
    affectedLinksCount,
    organizationSlug,
    organizationId,
    onSuccess,
  });

  const noOtherAgreements =
    agreementSearch.trim().length === 0 && availableAgreements.length === 0;

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <div className="bg-warning/10 flex h-10 w-10 items-center justify-center rounded-full">
              <AlertTriangle className="text-warning h-5 w-5" />
            </div>
            <div>
              <div>
                <Trans>Archive Agreement</Trans>
              </div>
              <DialogDescription className="sr-only mt-1 text-base font-normal">
                <Trans>Are you sure you want to archive this Agreement?</Trans>
              </DialogDescription>
            </div>
          </DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(handleArchive)}
            className="space-y-6"
          >
            <DialogSection className="space-y-4">
              <div className="bg-warning/10 border-warning/20 rounded-lg border p-4">
                <div className="flex items-start gap-3">
                  <Link2 className="text-warning mt-0.5 h-5 w-5 shrink-0" />
                  <div className="flex-1 space-y-1">
                    <p className="text-foreground font-medium">
                      <Plural
                        value={affectedLinksCount}
                        one="# link will be affected"
                        other="# links will be affected"
                      />
                    </p>
                    <p className="text-muted-foreground text-sm">
                      <Trans>
                        If you archive{" "}
                        <span className="font-medium">
                          &ldquo;{agreementName}&rdquo;
                        </span>
                        ,{" "}
                        <Plural
                          value={affectedLinksCount}
                          one="# link will"
                          other="# links will"
                        />{" "}
                        no longer be protected by this agreement.
                      </Trans>
                    </p>
                    <p className="text-muted-foreground mt-2 text-sm font-medium">
                      <Trans>
                        What would you like to do with the affected links?
                      </Trans>
                    </p>
                  </div>
                </div>
              </div>

              <FormField
                control={form.control}
                name="action"
                render={({ field }) => (
                  <FormItem>
                    <FormControl>
                      <RadioGroup
                        onValueChange={(value) => {
                          field.onChange(value);
                          if (value !== "replace") {
                            form.setValue("replacementDocumentId", undefined);
                          }
                        }}
                        value={field.value}
                        className="space-y-3"
                      >
                        <div
                          className={cn(
                            "border-border hover:bg-muted flex cursor-pointer items-start gap-3 rounded-lg border p-4 transition-colors",
                            selectedAction === "replace" &&
                              "border-foreground/20 bg-muted",
                          )}
                        >
                          <RadioGroupItem
                            value="replace"
                            id="replace"
                            className="mt-0.5"
                          />
                          {/* eslint-disable-next-line jsx-a11y/label-has-associated-control -- id-linked */}
                          <label
                            htmlFor="replace"
                            className="flex-1 cursor-pointer space-y-1"
                          >
                            <span className="text-foreground flex items-center gap-2 text-sm font-medium">
                              <Trans>Choose a replacement Agreement</Trans>
                            </span>
                            <span className="text-muted-foreground block text-xs">
                              <Trans>
                                Select another agreement to protect the links
                              </Trans>
                            </span>
                          </label>
                        </div>

                        <div
                          className={cn(
                            "border-border hover:bg-muted flex cursor-pointer items-start gap-3 rounded-lg border p-4 transition-colors",
                            selectedAction === "disable" &&
                              "border-foreground/20 bg-muted",
                          )}
                        >
                          <RadioGroupItem
                            value="disable"
                            id="disable"
                            className="mt-0.5"
                          />
                          {/* eslint-disable-next-line jsx-a11y/label-has-associated-control -- id-linked */}
                          <label
                            htmlFor="disable"
                            className="flex-1 cursor-pointer space-y-1"
                          >
                            <span className="text-foreground flex items-center gap-2 text-sm font-medium">
                              <Trans>Disable access to the links</Trans>
                            </span>
                            <span className="text-muted-foreground block text-xs">
                              <Trans>
                                Links will be archived and no longer accessible
                              </Trans>
                            </span>
                          </label>
                        </div>

                        <div
                          className={cn(
                            "border-border hover:bg-muted flex cursor-pointer items-start gap-3 rounded-lg border p-4 transition-colors",
                            selectedAction === "remove" &&
                              "border-foreground/20 bg-muted",
                          )}
                        >
                          <RadioGroupItem
                            value="remove"
                            id="remove"
                            className="mt-0.5"
                          />
                          {/* eslint-disable-next-line jsx-a11y/label-has-associated-control -- id-linked */}
                          <label
                            htmlFor="remove"
                            className="flex-1 cursor-pointer space-y-1"
                          >
                            <span className="text-foreground flex items-center gap-2 text-sm font-medium">
                              <Trans>
                                Leave the links without Agreement requirement
                              </Trans>
                            </span>
                            <span className="text-muted-foreground block text-xs">
                              <Trans>
                                Remove agreement protection from links
                              </Trans>
                            </span>
                          </label>
                        </div>
                      </RadioGroup>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {selectedAction === "replace" && (
                <div className="bg-muted border-border rounded-lg border p-2">
                  <FormField
                    control={form.control}
                    name="replacementDocumentId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-foreground text-sm font-medium">
                          <Trans>Replacement Agreement</Trans>
                        </FormLabel>
                        <FormControl>
                          <DropdownSelect
                            value={field.value || null}
                            placeholder={t(msg`Select an agreement`)}
                            disabled={isArchiving}
                            onSearchChange={setAgreementSearch}
                            options={
                              noOtherAgreements
                                ? [
                                    {
                                      value: "__none__",
                                      label: t(
                                        msg`No other agreements available`,
                                      ),
                                      disabled: true,
                                    },
                                  ]
                                : availableAgreements.map((agreement) => ({
                                    value: agreement.id,
                                    label: agreement.name,
                                    keywords: [agreement.name, agreement.id],
                                  }))
                            }
                            onValueChange={(value) =>
                              field.onChange(value ?? "")
                            }
                          />
                        </FormControl>
                        <FormMessage />
                        {noOtherAgreements && (
                          <p className="text-muted-foreground mt-1.5 text-xs">
                            <Trans>
                              You need at least one other active agreement to
                              use as a replacement.
                            </Trans>
                          </p>
                        )}
                      </FormItem>
                    )}
                  />
                </div>
              )}
            </DialogSection>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={handleClose}
                disabled={isArchiving}
                text={t(msg`Cancel`)}
              />
              <Button
                type="submit"
                disabled={
                  isArchiving ||
                  (selectedAction === "replace" &&
                    (!form.watch("replacementDocumentId") || noOtherAgreements))
                }
                loading={isArchiving}
                icon={<Archive className="h-4 w-4" />}
                text={t(msg`Archive Agreement`)}
              />
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
