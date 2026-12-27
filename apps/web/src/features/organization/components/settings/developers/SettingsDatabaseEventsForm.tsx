"use client";

import { useCallback, useMemo, type ReactNode } from "react";
import { useLingui } from "@lingui/react/macro";

import {
  WEBHOOK_EVENT_CATALOG,
  type WebhookActionName,
  type WebhookObjectName,
} from "@hvelv/shared/webhooks/events";
import { Button } from "@hvelv/ui/components/button";
import {
  Archive,
  ArchiveRestore,
  Copy,
  Trash2,
} from "@hvelv/ui/components/icons";

import {
  DropdownSelect,
  type DropdownOption,
} from "@/components/common/forms/DropdownSelect";
import {
  ActionIconActivated,
  ActionIconAll,
  ActionIconCreated,
  ActionIconDeactivated,
  ActionIconDeleted,
  ActionIconUpdated,
  ObjectIconAll,
  ObjectIconDataroom,
  ObjectIconDocument,
  ObjectIconFolder,
  ObjectIconLink,
  ObjectIconQA,
} from "@/components/common/icons/webhookIcons";

export type WebhookOperationAction = WebhookActionName;

export type WebhookOperation = {
  object: string | null;
  action: WebhookOperationAction;
  /** Client-only React list key; not sent to the API. */
  clientKey?: string | undefined;
};

type UpdateOperationFn = (
  index: number,
  field: "object" | "action",
  value: string | null,
) => void;

type RemoveOperationFn = (index: number) => void;

function firstOptionValue(options: DropdownOption[]): string | null {
  for (const o of options) {
    if ("value" in o) return o.value;
  }
  return null;
}

function getObjectIcon(objectValue: string) {
  switch (objectValue) {
    case "*":
      return <ObjectIconAll className="h-4 w-4" />;
    case "link":
      return <ObjectIconLink className="h-4 w-4" />;
    case "document":
      return <ObjectIconDocument className="h-4 w-4" />;
    case "folder":
      return <ObjectIconFolder className="h-4 w-4" />;
    case "dataroom":
      return <ObjectIconDataroom className="h-4 w-4" />;
    default:
      return <ObjectIconAll className="h-4 w-4" />;
  }
}

export function SettingsDatabaseEventsForm({
  events,
  updateOperation,
  removeOperation,
  disabled = false,
}: {
  events: WebhookOperation[];
  updateOperation?: UpdateOperationFn | undefined;
  removeOperation?: RemoveOperationFn | undefined;
  disabled?: boolean | undefined;
}) {
  const { t } = useLingui();

  // Only labels/icons live here; events derive from WEBHOOK_EVENT_CATALOG so the
  // picker can never offer an event the backend does not emit.
  const actionMeta = useMemo(
    () => ({
      "*": { label: t`All`, icon: <ActionIconAll className="h-4 w-4" /> },
      created: {
        label: t`Created`,
        icon: <ActionIconCreated className="h-4 w-4" />,
      },
      updated: {
        label: t`Updated`,
        icon: <ActionIconUpdated className="h-4 w-4" />,
      },
      deleted: {
        label: t`Deleted`,
        icon: <ActionIconDeleted className="h-4 w-4" />,
      },
      viewed: {
        label: t`Viewed`,
        icon: <ObjectIconLink className="h-4 w-4" />,
      },
      duplicated: {
        label: t`Duplicated`,
        icon: <Copy className="h-4 w-4" />,
      },
      archived: {
        label: t`Archived`,
        icon: <Archive className="h-4 w-4" />,
      },
      unarchived: {
        label: t`Unarchived`,
        icon: <ArchiveRestore className="h-4 w-4" />,
      },
      activated: {
        label: t`Activated`,
        icon: <ActionIconActivated className="h-4 w-4" />,
      },
      deactivated: {
        label: t`Deactivated`,
        icon: <ActionIconDeactivated className="h-4 w-4" />,
      },
      downloaded: {
        label: t`Downloaded`,
        icon: <ObjectIconDocument className="h-4 w-4" />,
      },
      restored: {
        label: t`Restored`,
        icon: <ArchiveRestore className="h-4 w-4" />,
      },
      trashed: {
        label: t`Trashed`,
        icon: <Trash2 className="h-4 w-4" />,
      },
      permanently_deleted: {
        label: t`Permanently deleted`,
        icon: <ActionIconDeleted className="h-4 w-4" />,
      },
      version_added: {
        label: t`Version added`,
        icon: <ActionIconCreated className="h-4 w-4" />,
      },
      version_restored: {
        label: t`Version restored`,
        icon: <ArchiveRestore className="h-4 w-4" />,
      },
      question_asked: {
        label: t`Question asked`,
        icon: <ObjectIconQA className="h-4 w-4" />,
      },
      question_answered: {
        label: t`Question answered`,
        icon: <ObjectIconQA className="h-4 w-4" />,
      },
      ping: {
        label: t`Ping`,
        icon: <ActionIconAll className="h-4 w-4" />,
      },
      joined: {
        label: t`Joined`,
        icon: <ActionIconCreated className="h-4 w-4" />,
      },
      role_changed: {
        label: t`Role changed`,
        icon: <ActionIconUpdated className="h-4 w-4" />,
      },
      removed: {
        label: t`Removed`,
        icon: <Trash2 className="h-4 w-4" />,
      },
      accepted: {
        label: t`Accepted`,
        icon: <ActionIconActivated className="h-4 w-4" />,
      },
      verified: {
        label: t`Verified`,
        icon: <ActionIconActivated className="h-4 w-4" />,
      },
      ready: {
        label: t`Ready`,
        icon: <ActionIconCreated className="h-4 w-4" />,
      },
      uploaded: {
        label: t`Uploaded`,
        icon: <ActionIconCreated className="h-4 w-4" />,
      },
      canceled: {
        label: t`Canceled`,
        icon: <Trash2 className="h-4 w-4" />,
      },
      past_due: {
        label: t`Past due`,
        icon: <ActionIconDeleted className="h-4 w-4" />,
      },
      invited: {
        label: t`Invited`,
        icon: <ActionIconCreated className="h-4 w-4" />,
      },
      task_submitted: {
        label: t`Task submitted`,
        icon: <ActionIconCreated className="h-4 w-4" />,
      },
      task_approved: {
        label: t`Task approved`,
        icon: <ActionIconActivated className="h-4 w-4" />,
      },
      task_rejected: {
        label: t`Task rejected`,
        icon: <ActionIconDeleted className="h-4 w-4" />,
      },
      task_waived: {
        label: t`Task waived`,
        icon: <Archive className="h-4 w-4" />,
      },
      task_closed: {
        label: t`Task closed`,
        icon: <ArchiveRestore className="h-4 w-4" />,
      },
      retargeted: {
        label: t`Retargeted`,
        icon: <ActionIconUpdated className="h-4 w-4" />,
      },
    }),
    [t],
  ) satisfies Record<
    WebhookOperationAction,
    { label: string; icon: ReactNode }
  >;

  const getActionOptions = useCallback(
    (objectValue: string | null): DropdownOption[] => {
      if (objectValue === "*") {
        return [
          {
            value: "*",
            label: actionMeta["*"].label,
            icon: actionMeta["*"].icon,
          },
        ];
      }
      const actions =
        objectValue &&
        (Object.keys(WEBHOOK_EVENT_CATALOG) as WebhookObjectName[]).includes(
          objectValue as WebhookObjectName,
        )
          ? WEBHOOK_EVENT_CATALOG[objectValue as WebhookObjectName]
          : [];
      const downloadIcon =
        objectValue === "folder" ? (
          <ObjectIconFolder className="h-4 w-4" />
        ) : objectValue === "dataroom" ? (
          <ObjectIconDataroom className="h-4 w-4" />
        ) : (
          <ObjectIconDocument className="h-4 w-4" />
        );
      return actions.map((action) => {
        const meta = actionMeta[action];
        return {
          value: action,
          label: meta.label,
          icon: action === "downloaded" ? downloadIcon : meta.icon,
        };
      });
    },
    [actionMeta],
  );

  const objectLabels = useMemo<Record<string, string>>(
    () => ({
      link: t`Links`,
      document: t`Documents`,
      folder: t`Folders`,
      dataroom: t`Datarooms`,
      test: t`Test`,
      viewer: t`Viewers`,
      group: t`Groups`,
      member: t`Members`,
      subscription: t`Subscriptions`,
      export: t`Exports`,
      file: t`Files`,
      agreement: t`Agreements`,
      domain: t`Domains`,
    }),
    [t],
  );

  // Derived from the catalog so every subscribable object is offerable
  // (member/subscription/export/file/agreement/domain were missing).
  const objectOptions = useMemo(
    () => [
      { value: "*", label: t`All objects`, icon: getObjectIcon("*") },
      ...Object.keys(WEBHOOK_EVENT_CATALOG).map((object) => ({
        value: object,
        label: objectLabels[object] ?? object,
        icon: getObjectIcon(object),
      })),
    ],
    [t, objectLabels],
  );

  return (
    <div className="space-y-2">
      {events.map((operation, index) => {
        const actionDropdownOptions = operation.object
          ? getActionOptions(operation.object)
          : [];
        const actionDisabled = disabled || !operation.object;

        return (
          <div
            key={
              operation.clientKey ?? `${operation.object}-${operation.action}`
            }
            className="grid items-center gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"
          >
            <DropdownSelect
              value={operation.object}
              placeholder={t`Select object`}
              options={objectOptions}
              disabled={disabled}
              onValueChange={(newValue) => {
                updateOperation?.(index, "object", newValue);
                if (!updateOperation) return;
                if (!newValue) return;

                const allowedOptions = getActionOptions(newValue);

                const nextAction = allowedOptions.some(
                  (allowedOption) =>
                    "value" in allowedOption &&
                    allowedOption.value === operation.action,
                )
                  ? operation.action
                  : (firstOptionValue(allowedOptions) ?? "*");

                updateOperation(index, "action", nextAction);
              }}
            />

            <DropdownSelect
              value={operation.action}
              placeholder={
                operation.object ? t`Select action` : t`Select object first`
              }
              options={actionDropdownOptions}
              disabled={actionDisabled}
              onValueChange={(newValue) =>
                updateOperation?.(index, "action", newValue || "*")
              }
            />

            {operation.object && !disabled ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                tooltip={t`Remove`}
                onClick={() => removeOperation?.(index)}
                icon={<Trash2 className="h-4 w-4" />}
              />
            ) : (
              <div className="hidden h-8 w-8 sm:block" />
            )}
          </div>
        );
      })}
    </div>
  );
}
