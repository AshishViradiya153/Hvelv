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
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@hvelv/ui/components/form";
import { Input } from "@hvelv/ui/components/input";
import { Spinner } from "@hvelv/ui/components/spinner";

import { NewFileLinkPermsSheet } from "@/features/content/components/upload/NewFileLinkPermsSheet";
import { approveSheetKey } from "@/features/datarooms/shared/approveEachPrompt";

import { useNotionDialog } from "./useNotionDialog";
import { useNotionDialogSubmit } from "./useNotionDialogSubmit";

interface NotionDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (() => void) | undefined;
  documentId?: string | undefined;
  mode?: "create" | "version" | undefined;
  dataRoomId?: string | null | undefined;
  folderId?: string | null | undefined;
  organizationSlug?: string | null | undefined;
  organizationId: string;
}

export const NotionDialog = ({
  isOpen,
  onClose,
  onSuccess,
  documentId,
  mode = "create",
  dataRoomId = null,
  folderId = null,
  organizationSlug = null,
  organizationId,
}: NotionDialogProps) => {
  const { t } = useLingui();
  const { form, isCheckingNotionUrl, isNotionUrlPublic, handleClose } =
    useNotionDialog({ onClose });
  const {
    isPending,
    handleNotionSubmit,
    handleApproveSheetClose,
    newFilePermsOpen,
    pendingPermDocs,
    newFilePermissionsLinks,
    promptRoomId,
  } = useNotionDialogSubmit({
    form,
    onClose,
    onSuccess,
    mode,
    documentId,
    dataRoomId,
    folderId,
    organizationSlug,
    organizationId,
  });

  const isBusy = isPending || isCheckingNotionUrl;

  return (
    <>
      <Dialog
        open={isOpen}
        onOpenChange={(open) => {
          if (!open) handleClose();
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {mode === "version" ? (
                <Trans>Add Notion Version</Trans>
              ) : (
                <Trans>Add Notion Page</Trans>
              )}
            </DialogTitle>
            <DialogDescription className="sr-only">
              {mode === "version" ? (
                <Trans>Add a new version of this Notion document.</Trans>
              ) : (
                <Trans>
                  Import a Notion page as a document to your workspace.
                </Trans>
              )}
            </DialogDescription>
          </DialogHeader>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleNotionSubmit)}>
              <DialogSection>
                <FormField
                  control={form.control}
                  name="notionUrl"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        <Trans>Notion Page URL</Trans>
                      </FormLabel>
                      <FormControl>
                        <Input
                          placeholder={t`https://notion.so/your-page`}
                          autoComplete="off"
                          disabled={isPending}
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />

                      {form.watch("notionUrl") &&
                        form.watch("notionUrl").length >= 10 && (
                          <div className="mt-1 flex items-center gap-2 text-xs">
                            {isCheckingNotionUrl ? (
                              <>
                                <Spinner className="h-3 w-3" />
                                <span className="text-muted-foreground">
                                  <Trans>Validating URL...</Trans>
                                </span>
                              </>
                            ) : isNotionUrlPublic === false ? (
                              <span className="text-destructive">
                                <Trans>
                                  This page is not publicly accessible
                                </Trans>
                              </span>
                            ) : isNotionUrlPublic === true ? (
                              <span className="text-success">
                                <Trans>
                                  ✓ This page is publicly accessible
                                </Trans>
                              </span>
                            ) : null}
                          </div>
                        )}
                      <p className="text-muted-foreground mt-2 text-xs">
                        <Trans>
                          Your Notion page needs to be shared publicly.
                        </Trans>
                      </p>
                    </FormItem>
                  )}
                />
              </DialogSection>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={isPending}
                  onClick={handleClose}
                  text={t`Cancel`}
                />
                <Button
                  type="submit"
                  disabled={isPending}
                  text={isPending ? t`Adding` : t`Save`}
                  loading={isBusy}
                />
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
      <NewFileLinkPermsSheet
        key={approveSheetKey(pendingPermDocs, newFilePermissionsLinks)}
        open={newFilePermsOpen}
        documents={pendingPermDocs}
        links={newFilePermissionsLinks}
        dataRoomId={promptRoomId}
        organizationId={organizationId}
        organizationSlug={organizationSlug}
        onClose={handleApproveSheetClose}
      />
    </>
  );
};
