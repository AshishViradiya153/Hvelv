"use client";

import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";

import type { TrMsg } from "@hvelv/shared/lib/i18n/msgTr";
import { Button } from "@hvelv/ui/components/button";
import { FormItem } from "@hvelv/ui/components/form";
import { Download, ExternalLink, Upload } from "@hvelv/ui/components/icons";
import { Label } from "@hvelv/ui/components/label";
import { cn } from "@hvelv/ui/lib/utils";

import { DropdownSelect } from "@/components/common/forms/DropdownSelect";
import type { BoardItemAction } from "@/features/datarooms/lib/boardItemAction";
import {
  boardItemActionTypeSchema,
  type BoardItemActionType,
} from "@/features/datarooms/schemas/board";

import { ActionPrimary } from "./primary";

function buildActionOptions(translate: TrMsg) {
  return [
    {
      value: "LINK" as const,
      label: translate(msg`Link`),
      icon: <ExternalLink className="h-4 w-4" />,
    },
    {
      value: "FILE_DOWNLOAD" as const,
      label: translate(msg`File download`),
      icon: <Download className="h-4 w-4" />,
    },
    {
      value: "FILE_UPLOAD" as const,
      label: translate(msg`Upload file`),
      icon: <Upload className="h-4 w-4" />,
    },
  ];
}

function isActionType(value: string): value is BoardItemActionType {
  return boardItemActionTypeSchema.safeParse(value).success;
}

export function ActionField({
  action,
  disabled = false,
  organizationSlug,
  dataRoomId,
  organizationId,
  onConfigure,
}: {
  action: BoardItemAction | null;
  disabled?: boolean | undefined;
  organizationSlug: string;
  dataRoomId: string;
  organizationId: string;
  onConfigure: (type: BoardItemActionType) => void;
}) {
  const { t, i18n } = useLingui();
  const options = buildActionOptions((m) => i18n._(m));

  return (
    <div className="grid items-start gap-2 sm:grid-cols-[160px_1fr] sm:gap-4">
      <Label className="pt-2">
        <Trans>Action</Trans>
      </Label>
      <FormItem>
        {action ? (
          <div className="flex flex-col items-start gap-2">
            <ActionPrimary
              action={action}
              organizationSlug={organizationSlug}
              dataRoomId={dataRoomId}
              organizationId={organizationId}
              disabled={disabled}
              className="w-full sm:w-auto"
            />
            <Button
              type="button"
              variant="link"
              className={cn("h-auto px-0 text-sm")}
              disabled={disabled}
              text={t`Edit`}
              onClick={() => onConfigure(action.type)}
            />
          </div>
        ) : (
          <DropdownSelect
            value={null}
            placeholder={t`Add action`}
            disabled={disabled}
            options={options}
            showSearch={false}
            showChevron
            contentAlign="start"
            menuLabel={t`Action`}
            onValueChange={(value) => {
              if (!value || !isActionType(value)) return;
              onConfigure(value);
            }}
          />
        )}
      </FormItem>
    </div>
  );
}
