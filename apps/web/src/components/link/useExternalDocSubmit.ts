"use client";

import { useCallback, useState, useTransition } from "react";
import { useLingui } from "@lingui/react/macro";
import type { FieldValues, UseFormReturn } from "react-hook-form";
import { toast } from "sonner";

import type { ActionOutcome } from "@/features/auth/server/flows/actionMiddleware";
import type {
  NewFilePermDoc,
  NewFilePermLink,
} from "@/features/content/components/upload/NewFileLinkPermsSheet";
import {
  buildApproveDocs,
  toastApproveSkipped,
  tryOpenApprovePrompt,
} from "@/features/datarooms/shared/approveEachPrompt";
import { addDocVersion, createDocument } from "@/lib/actions/doc";

/** Approve-prompt state shared by every "add to dataroom" dialog surface
 * (link/notion create, AddToRoom, TransferToRoom). */
export function useApprovePromptState() {
  const { t } = useLingui();
  const [newFilePermsOpen, setNewFilePermsOpen] = useState(false);
  const [pendingPermDocs, setPendingPermDocs] = useState<NewFilePermDoc[]>([]);
  const [newFilePermissionsLinks, setNewFilePermissionsLinks] = useState<
    NewFilePermLink[]
  >([]);
  const [promptRoomId, setPromptRoomId] = useState<string | null>(null);

  const openPrompt = useCallback(
    (result: {
      dataRoomId: string;
      documents: NewFilePermDoc[];
      links: NewFilePermLink[];
    }) => {
      setPromptRoomId(result.dataRoomId);
      setPendingPermDocs(result.documents);
      setNewFilePermissionsLinks(result.links);
      setNewFilePermsOpen(true);
    },
    [],
  );

  const handleApproveSheetClose = useCallback(
    (reason: "applied" | "dismissed") => {
      if (reason === "dismissed") {
        toastApproveSkipped(t);
      }
      setNewFilePermsOpen(false);
      setPendingPermDocs([]);
      setNewFilePermissionsLinks([]);
      setPromptRoomId(null);
    },
    [t],
  );

  return {
    newFilePermsOpen,
    pendingPermDocs,
    newFilePermissionsLinks,
    promptRoomId,
    openPrompt,
    handleApproveSheetClose,
  };
}

export type ExternalDocResolution =
  | { ok: true; externalUri: string; documentName: string }
  | { ok: false; title: string; description: string };

export interface ExternalDocSubmitLabels {
  loadingVersion: string;
  loadingCreate: string;
  versionFailed: string;
  createFailed: string;
  addedSuccess: (documentName: string) => string;
  promptFailureDescription: string;
  promptLogLabel: string;
  saveErrorLogPrefix: string;
}

interface ExternalDocSubmitOptions<TData extends FieldValues> {
  form: UseFormReturn<TData>;
  onClose: () => void;
  onSuccess?: (() => void) | undefined;
  mode?: "create" | "version" | undefined;
  documentId?: string | undefined;
  dataRoomId?: string | null | undefined;
  folderId?: string | null | undefined;
  organizationSlug?: string | null | undefined;
  organizationId: string;
  type: "link" | "notion";
  resolve: (data: TData) => ExternalDocResolution;
  labels: ExternalDocSubmitLabels;
}

/** Shared create/version submit flow for external docs (link URL, Notion
 * page): validate via `resolve`, then add version or create + approve prompt. */
export function useExternalDocSubmit<TData extends FieldValues>({
  form,
  onClose,
  onSuccess,
  mode = "create",
  documentId,
  dataRoomId = null,
  folderId = null,
  organizationSlug = null,
  organizationId,
  type,
  resolve,
  labels,
}: ExternalDocSubmitOptions<TData>) {
  const { t } = useLingui();
  const [isPending, startTransition] = useTransition();
  const approve = useApprovePromptState();
  const { openPrompt } = approve;

  const handleSubmit = useCallback(
    (data: TData) => {
      const resolution = resolve(data);
      if (!resolution.ok) {
        toast.error(resolution.title, {
          description: resolution.description,
        });
        return;
      }
      const { externalUri, documentName } = resolution;

      startTransition(async () => {
        try {
          if (!organizationId) {
            toast.error(t`Organization not loaded`);
            return;
          }
          const isVersionMode = mode === "version" && documentId;

          if (isVersionMode) {
            const versionPromise = addDocVersion({
              documentId,
              organizationId,
              externalUri,
              type,
              contentType: null,
              numPages: 1,
            });

            toast.promise(versionPromise, {
              loading: labels.loadingVersion,
              success: (
                result: ActionOutcome<{
                  id: string;
                  versionNumber: number;
                }>,
              ) => {
                // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- runtime RPC guard
                if (result.success && result.data) {
                  onClose();
                  onSuccess?.();
                  form.reset();
                  const versionNumber = result.data.versionNumber;
                  return t`Version ${versionNumber} has been added successfully`;
                }
                throw new Error(result.error || labels.versionFailed);
              },
              error: (err: unknown) =>
                err instanceof Error ? err.message : labels.versionFailed,
            });
            await versionPromise.catch(() => undefined);
          } else {
            const createPromise = createDocument({
              name: documentName,
              externalUri,
              type,
              contentType: null,
              numPages: 1,
              destinationFolderId: folderId ?? null,
              dataRoomId: dataRoomId || null,
              isRoomRootUpload: dataRoomId ? !folderId : false,
              organizationId,
            });

            toast.promise(createPromise, {
              loading: labels.loadingCreate,
              success: (
                result: ActionOutcome<{
                  id: string;
                  name: string;
                  parentId: string | null;
                }>,
              ) => {
                // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- runtime RPC guard
                if (result.success && result.data) {
                  const createdId = result.data.id;
                  if (dataRoomId && organizationSlug && organizationId) {
                    // The prompt sheet lives inside this dialog: closing
                    // first can unmount it before the prompt resolves.
                    void (async () => {
                      const promptResult = await tryOpenApprovePrompt({
                        organizationId,
                        dataRoomId,
                        documents: buildApproveDocs(
                          {
                            documentIdsFromDirectAdd: [createdId],
                            directAddNameById: new Map([
                              [createdId, documentName],
                            ]),
                          },
                          t,
                        ),
                        failureDescription: labels.promptFailureDescription,
                        logLabel: labels.promptLogLabel,
                        translate: t,
                      });
                      if (promptResult.shouldDeferParentClose) {
                        openPrompt(promptResult);
                        onSuccess?.();
                        return;
                      }
                      form.reset();
                      onSuccess?.();
                      onClose();
                    })();
                  } else {
                    form.reset();
                    onSuccess?.();
                    onClose();
                  }
                  return labels.addedSuccess(documentName);
                }
                throw new Error(result.error || labels.createFailed);
              },
              error: (err: unknown) =>
                err instanceof Error ? err.message : labels.createFailed,
            });
            await createPromise.catch(() => undefined);
          }
        } catch (error) {
          console.error(labels.saveErrorLogPrefix, error);
          const message =
            mode === "version" ? labels.versionFailed : labels.createFailed;
          toast.error(message, {
            description:
              error instanceof Error
                ? error.message
                : t`An unexpected error occurred`,
          });
        }
      });
    },
    [
      resolve,
      onClose,
      form,
      onSuccess,
      mode,
      documentId,
      dataRoomId,
      folderId,
      organizationSlug,
      organizationId,
      type,
      labels,
      openPrompt,
      t,
    ],
  );

  return {
    isPending,
    handleSubmit,
    handleApproveSheetClose: approve.handleApproveSheetClose,
    newFilePermsOpen: approve.newFilePermsOpen,
    pendingPermDocs: approve.pendingPermDocs,
    newFilePermissionsLinks: approve.newFilePermissionsLinks,
    promptRoomId: approve.promptRoomId,
  };
}
