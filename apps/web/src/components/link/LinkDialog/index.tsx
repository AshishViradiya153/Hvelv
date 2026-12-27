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

import { NewFileLinkPermsSheet } from "@/features/content/components/upload/NewFileLinkPermsSheet";
import { approveSheetKey } from "@/features/datarooms/shared/approveEachPrompt";

import { useLinkDialog } from "./useLinkDialog";
import { useLinkDialogSubmit } from "./useLinkDialogSubmit";

interface LinkDialogProps {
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

export const LinkDialog = ({
  isOpen,
  onClose,
  onSuccess,
  documentId,
  mode = "create",
  dataRoomId = null,
  folderId = null,
  organizationSlug = null,
  organizationId,
}: LinkDialogProps) => {
  const { t } = useLingui();
  const { form, handleClose } = useLinkDialog({ onClose });
  const {
    isPending,
    handleLinkSubmit,
    handleApproveSheetClose,
    newFilePermsOpen,
    pendingPermDocs,
    newFilePermissionsLinks,
    promptRoomId,
  } = useLinkDialogSubmit({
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
                <Trans>Add Link Version</Trans>
              ) : (
                <Trans>Add Link</Trans>
              )}
            </DialogTitle>
            <DialogDescription className="sr-only">
              {mode === "version" ? (
                <Trans>Add a new version of this link document.</Trans>
              ) : (
                <Trans>
                  Add an external web link as a document to your workspace.
                </Trans>
              )}
            </DialogDescription>
          </DialogHeader>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleLinkSubmit)}>
              <DialogSection className="space-y-4">
                <FormField
                  control={form.control}
                  name="linkUrl"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        <Trans>Link URL</Trans>
                      </FormLabel>
                      <FormControl>
                        <Input
                          placeholder={t`https://example.com/your-page`}
                          autoComplete="off"
                          disabled={isPending}
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                      <p className="text-muted-foreground mt-2 text-xs">
                        <Trans>
                          Only public http(s) links are supported. Viewers see a
                          link page and are tracked when they open it.
                        </Trans>
                      </p>
                    </FormItem>
                  )}
                />

                {mode !== "version" ? (
                  <FormField
                    control={form.control}
                    name="linkName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>
                          <Trans>Name</Trans>
                        </FormLabel>
                        <FormControl>
                          <Input
                            placeholder={t`e.g. Product tour`}
                            autoComplete="off"
                            disabled={isPending}
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                        <p className="text-muted-foreground mt-2 text-xs">
                          <Trans>
                            Optional — defaults to the link's domain.
                          </Trans>
                        </p>
                      </FormItem>
                    )}
                  />
                ) : null}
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
                  loading={isPending}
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
