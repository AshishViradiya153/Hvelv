"use client";

import { useMemo, useState } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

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
import { Folder, Upload } from "@hvelv/ui/components/icons";
import { InfoIcon } from "@hvelv/ui/components/infoIcon";
import { Label } from "@hvelv/ui/components/label";

import { DropdownSelect } from "@/components/common/forms/DropdownSelect";
import { useRooms } from "@/features/datarooms";
import {
  FolderTree,
  useAllFolders,
  useAllRoomFolders,
} from "@/features/folders";
import { useOrganization } from "@/features/organization";

export type AgreementSaveDestMode = "all_documents" | "dataroom";

export type AgreementSavePayload =
  | { destination: "all_documents"; folderId: string | null }
  | {
      destination: "dataroom";
      dataRoomId: string;
      roomFolderId: string | null;
    };

export interface AgreementSaveDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  organizationSlug: string;
  onConfirm: (payload: AgreementSavePayload) => void;
}

export function AgreementSaveDialog({
  open,
  onOpenChange,
  organizationSlug,
  onConfirm,
}: AgreementSaveDialogProps) {
  const { t } = useLingui();
  const { organization } = useOrganization({ organizationSlug });
  const organizationId = organization?.id;
  const [destinationMode, setDestinationMode] =
    useState<AgreementSaveDestMode>("all_documents");
  const [selectedDataroomId, setSelectedDataroomId] = useState<string | null>(
    null,
  );
  const [selectedOrgFolderId, setSelectedOrgFolderId] = useState<string | null>(
    null,
  );
  const [selectedDrFolderId, setSelectedDrFolderId] = useState<string | null>(
    null,
  );

  const destinationOptions = useMemo(
    () => [
      { value: "all_documents", label: t`All documents` },
      { value: "dataroom", label: t`Data room` },
    ],
    [t],
  );

  const { folders: orgFolders, isPending: orgFoldersIsPending } = useAllFolders(
    {
      organizationSlug,
      organizationId,
      activeFilter: "organization",
      enabled: open,
    },
  );

  const { datarooms, isPending: dataroomsIsPending } = useRooms({
    organizationSlug,
    organizationId,
    enabled: open,
  });

  const { folders: dataRoomFolders, isPending: areDataRoomFoldersLoading } =
    useAllRoomFolders({
      organizationSlug,
      organizationId,
      dataroomId: selectedDataroomId,
      enabled:
        open && destinationMode === "dataroom" && Boolean(selectedDataroomId),
    });

  const handleContinue = () => {
    if (destinationMode === "all_documents") {
      onConfirm({
        destination: "all_documents",
        folderId: selectedOrgFolderId,
      });
      return;
    }

    if (!selectedDataroomId) {
      toast.error(t`Choose a data room`, {
        description: t`Select which data room should contain this agreement.`,
      });
      return;
    }

    onConfirm({
      destination: "dataroom",
      dataRoomId: selectedDataroomId,
      roomFolderId: selectedDrFolderId,
    });
  };

  const treeLoading =
    destinationMode === "all_documents"
      ? orgFoldersIsPending
      : areDataRoomFoldersLoading;

  const continueDisabled =
    treeLoading || (destinationMode === "dataroom" && !selectedDataroomId);

  const dataroomSelectOptions = useMemo(() => {
    if (datarooms.length === 0) {
      return [
        {
          value: "__none__",
          label: t`No active data rooms yet`,
          disabled: true,
        },
      ];
    }
    return datarooms.map((d) => ({
      value: d.id,
      label: d.name,
    }));
  }, [datarooms, t]);

  return (
    <Dialog
      key={open ? "open" : "closed"}
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Folder className="h-5 w-5" />
            <Trans>Where should this agreement be saved?</Trans>
          </DialogTitle>
          <DialogDescription className="sr-only">
            <Trans>
              Choose All documents or a data room, then a folder for the new
              agreement file.
            </Trans>
          </DialogDescription>
        </DialogHeader>
        <DialogSection>
          <DialogDescription className="text-muted-foreground mb-4">
            <Trans>
              The uploaded file is saved as an agreement. You can attach it to
              links afterward.
            </Trans>
          </DialogDescription>

          <div className="mb-4 grid w-full gap-2">
            <div className="flex items-center gap-1.5">
              <Label>
                <Trans>Destination</Trans>
              </Label>
              <InfoIcon
                size={14}
                content={t`All documents keeps the file in your organization library. Data room places it inside a specific room.`}
              />
            </div>
            <DropdownSelect
              value={destinationMode}
              placeholder={t`Select destination`}
              options={destinationOptions}
              onValueChange={(v) => {
                if (!v) return;
                const mode: AgreementSaveDestMode | null =
                  v === "dataroom" || v === "all_documents" ? v : null;
                if (!mode) return;
                setDestinationMode(mode);
                if (mode === "all_documents") {
                  setSelectedDataroomId(null);
                  setSelectedDrFolderId(null);
                } else {
                  setSelectedOrgFolderId(null);
                }
              }}
            />
          </div>

          {destinationMode === "dataroom" ? (
            <div className="mb-4 grid w-full gap-2">
              <Label>
                <Trans>Data room</Trans>
              </Label>
              <DropdownSelect
                value={selectedDataroomId ?? ""}
                placeholder={
                  dataroomsIsPending ? t`Loading…` : t`Choose a data room`
                }
                disabled={Boolean(dataroomsIsPending)}
                options={dataroomSelectOptions}
                onValueChange={(v) => {
                  if (!v || v === "__none__") {
                    setSelectedDataroomId(null);
                    setSelectedDrFolderId(null);
                    return;
                  }
                  setSelectedDataroomId(v);
                  setSelectedDrFolderId(null);
                }}
              />
            </div>
          ) : null}

          <div>
            <div className="text-foreground mb-2 text-sm font-medium">
              <Trans>Select destination folder:</Trans>
            </div>
            {destinationMode === "dataroom" && !selectedDataroomId ? (
              <p className="text-muted-foreground text-sm">
                <Trans>Choose a data room to see its folders.</Trans>
              </p>
            ) : destinationMode === "all_documents" ? (
              <FolderTree
                folders={treeLoading ? [] : orgFolders}
                selectedFolderId={selectedOrgFolderId}
                onSelectFolder={setSelectedOrgFolderId}
                rootLabel={t`All documents (root)`}
                isLoading={Boolean(treeLoading)}
              />
            ) : (
              <FolderTree
                folders={treeLoading ? [] : dataRoomFolders}
                selectedFolderId={selectedDrFolderId}
                onSelectFolder={setSelectedDrFolderId}
                rootLabel={t`Data room root`}
                isLoading={Boolean(treeLoading)}
              />
            )}
          </div>
        </DialogSection>
        <DialogFooter>
          <Button
            variant="outline"
            text={t`Cancel`}
            onClick={() => onOpenChange(false)}
          />
          <Button
            text={t`Continue to upload`}
            icon={<Upload className="h-4 w-4" />}
            disabled={continueDisabled}
            onClick={handleContinue}
          />
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
