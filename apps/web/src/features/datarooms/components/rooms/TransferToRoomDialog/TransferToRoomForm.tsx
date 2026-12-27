import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { DialogSection } from "@hvelv/ui/components/dialog";
import { Plus } from "@hvelv/ui/components/icons";
import { Input } from "@hvelv/ui/components/input";

import { DropdownSelect } from "@/components/common/forms/DropdownSelect";
import { PowerIcon, useRoomCapGate } from "@/features/billing";
import { useDestinationPicker } from "@/features/datarooms/hooks/rooms/useDestinationPicker";
import type { Room } from "@/features/datarooms/hooks/rooms/useRooms";
import { RoomFolderPicker } from "@/features/folders";

interface TransferToRoomFormProps {
  isCreatingNew: boolean;
  setIsCreatingNew: (value: boolean) => void;
  newDataroomName: string;
  setNewDataroomName: (value: string) => void;
  selectedDataroomId: string;
  setSelectedDataroomId: (value: string) => void;
  destination: ReturnType<typeof useDestinationPicker>;
  roomCap: ReturnType<typeof useRoomCapGate>;
  isSubmitting: boolean;
  isDataroomsPending: boolean;
  otherDatarooms: Room[];
  error: string | null;
  setError: (value: string | null) => void;
  organizationId?: string | undefined;
  organizationSlug?: string | undefined;
}

export function TransferToRoomForm({
  isCreatingNew,
  setIsCreatingNew,
  newDataroomName,
  setNewDataroomName,
  selectedDataroomId,
  setSelectedDataroomId,
  destination,
  roomCap,
  isSubmitting,
  isDataroomsPending,
  otherDatarooms,
  error,
  setError,
  organizationId,
  organizationSlug,
}: TransferToRoomFormProps) {
  const { t } = useLingui();

  return (
    <DialogSection className="space-y-4">
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant={!isCreatingNew ? "default" : "outline"}
            onClick={() => {
              setIsCreatingNew(false);
              setNewDataroomName("");
              destination.resetDestination();
              setError(null);
            }}
            text={t`Select Existing`}
          />
          <Button
            type="button"
            variant={isCreatingNew ? "default" : "outline"}
            onClick={() => {
              roomCap.guard(() => {
                setIsCreatingNew(true);
                setSelectedDataroomId("");
                destination.resetDestination();
                setError(null);
              });
            }}
            disabled={!roomCap.dataReady}
            icon={
              roomCap.atCapacity ? (
                <PowerIcon className="h-4 w-4" />
              ) : (
                <Plus className="h-4 w-4" />
              )
            }
            text={t`Create New`}
          />
        </div>
      </div>

      {isCreatingNew ? (
        <div className="space-y-2">
          <label
            htmlFor="transfer-dataroom-name"
            className="text-sm font-medium"
          >
            <Trans>Dataroom name</Trans>
          </label>
          <Input
            id="transfer-dataroom-name"
            placeholder={t`Enter dataroom name`}
            value={newDataroomName}
            onChange={(e) => {
              setNewDataroomName(e.target.value);
              setError(null);
            }}
            disabled={isSubmitting}
            autoFocus
          />
        </div>
      ) : (
        <div className="space-y-2">
          <label
            htmlFor="transfer-dataroom-select"
            className="text-sm font-medium"
          >
            <Trans>Dataroom</Trans>
          </label>
          <DropdownSelect
            value={selectedDataroomId}
            placeholder={t`Choose a dataroom`}
            disabled={isSubmitting || isDataroomsPending}
            options={
              isDataroomsPending
                ? [
                    {
                      value: "__loading__",
                      label: t`Loading datarooms`,
                      disabled: true,
                    },
                  ]
                : otherDatarooms.length > 0
                  ? otherDatarooms.map((dataroom) => ({
                      value: dataroom.id,
                      label: dataroom.name,
                      keywords: [dataroom.name, dataroom.id].filter(Boolean),
                    }))
                  : [
                      {
                        value: "__none__",
                        label: t`No other datarooms available`,
                        disabled: true,
                      },
                    ]
            }
            onValueChange={(value) => {
              setSelectedDataroomId(destination.selectDataroom(value));
              setError(null);
            }}
          />
        </div>
      )}

      {!isCreatingNew &&
      selectedDataroomId &&
      organizationId &&
      organizationSlug ? (
        <RoomFolderPicker
          scope={{
            kind: "dataroom",
            organizationId,
            organizationSlug,
            dataroomId: selectedDataroomId,
          }}
          selectedFolderId={destination.selectedFolderId}
          onSelectFolder={destination.setSelectedFolderId}
        />
      ) : null}

      {error && <p className="text-destructive text-sm">{error}</p>}
    </DialogSection>
  );
}
