"use client";

import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import {
  Archive,
  ArchiveRestore,
  ArrowLeftRight,
  ArrowUpRight,
  Copy,
  EditIcon,
  Eye,
  FilePlus2,
  FileSpreadsheet,
  Link2,
  Mail,
  Power,
  PowerOff,
  Settings,
  Tags,
} from "@hvelv/ui/components/icons";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@hvelv/ui/components/tooltip";
import { cn } from "@hvelv/ui/lib/utils";

import { type DropdownOption } from "@/components/common/forms/DropdownSelect";
import { RowActionsMenu } from "@/components/common/forms/RowActionsMenu";
import { lockIcon } from "@/features/billing";
import type { Link } from "@/features/links/hooks/useLinks";
import { toTabLabel, useTabActions } from "@/features/organization";
import { canRetargetDoc, LINK_TYPE } from "@/lib/constants/linkTypes";

import { LinkDisabledSwitch } from "../LinksTable.cells";
import type { LinksTableColumnsApi } from "./useLinksTableColumns";

interface LinksRowActionsProps {
  link: Link;
  api: LinksTableColumnsApi;
}

export function RowActionsCell({ link, api }: LinksRowActionsProps) {
  const { t } = useLingui();
  const { openTab } = useTabActions();
  const { state, actions, readOnly } = api;
  const {
    isPending,
    isArchivedView,
    isDataroomLinks,
    fileRequestMode,
    organizationSlug,
    advGate,
    setSendInvitationLink,
    setRetargetLink,
    setIndexDialogLink,
    setIndexOpen,
    setPermissionsLink,
    setScrollToNewFiles,
    setIsPermissionsOpen,
    hasPendingPermChangesRef,
    setEmbedDialogLink,
    setEmbedOpen,
  } = state;
  const {
    handleEdit,
    handleToggleActive,
    handlePreview,
    handleArchive,
    handleDuplicate,
    handleSingleLinkAssignTags,
  } = actions;
  const switchDisabled = isPending || readOnly;
  const previewDisabled = isPending || readOnly || !link.isActive;
  const moreOptionsDisabled =
    isPending || (readOnly ? !isDataroomLinks : !link.isActive);
  const readOnlyMutationDisabled = isPending || readOnly;
  return (
    <div className="flex items-center justify-end gap-1">
      <LinkDisabledSwitch
        link={link}
        onToggle={handleToggleActive}
        disabled={switchDisabled}
      />
      {link.linkType === LINK_TYPE.FILE_REQUEST_LINK ? null : (
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          icon={<Eye className="h-4 w-4" />}
          tooltip={t`Preview link`}
          onClick={() => handlePreview(link)}
          disabled={previewDisabled}
        />
      )}
      <Tooltip>
        <TooltipTrigger asChild>
          <span
            className={cn(
              "inline-flex",
              moreOptionsDisabled && "pointer-events-none opacity-50",
            )}
          >
            <RowActionsMenu
              placeholder={t`More options`}
              menuLabel={null}
              disabled={moreOptionsDisabled}
              options={(() => {
                const canRetarget = canRetargetDoc(link);
                const retargetLocked = advGate.isLocked("linkRetarget");
                const opts: DropdownOption[] = [
                  {
                    value: "open",
                    label: t`Open`,
                    icon: <ArrowUpRight className="h-4 w-4" />,
                  },
                  {
                    value: "edit",
                    label: t`Edit`,
                    icon: <EditIcon className="h-4 w-4" />,
                    disabled: readOnlyMutationDisabled,
                  },
                  link.isActive
                    ? {
                        value: "deactivate",
                        label: t`Deactivate`,
                        icon: <PowerOff className="h-4 w-4" />,
                        disabled: readOnlyMutationDisabled,
                      }
                    : {
                        value: "activate",
                        label: t`Activate`,
                        icon: <Power className="h-4 w-4" />,
                        disabled: readOnlyMutationDisabled,
                      },
                  {
                    value: "send-email",
                    label: t`Send via email`,
                    icon: lockIcon(
                      advGate.locked,
                      <Mail className="h-4 w-4" />,
                    ),
                    disabled: readOnlyMutationDisabled || !link.isActive,
                  },
                  ...(canRetarget
                    ? [
                        {
                          value: "change-document",
                          label: t`Change document`,
                          icon: lockIcon(
                            retargetLocked,
                            <ArrowLeftRight className="h-4 w-4" />,
                          ),
                          disabled:
                            readOnlyMutationDisabled ||
                            isArchivedView ||
                            !link.isActive,
                        },
                      ]
                    : []),
                  {
                    value: "duplicate",
                    label: t`Duplicate`,
                    icon: lockIcon(
                      fileRequestMode && advGate.locked,
                      <Copy className="h-4 w-4" />,
                    ),
                    disabled: readOnlyMutationDisabled,
                  },
                ];
                if (isDataroomLinks) {
                  opts.push(
                    {
                      value: "index",
                      label: t`Generate index`,
                      icon: <FileSpreadsheet className="h-4 w-4" />,
                      disabled: isPending,
                    },
                    {
                      value: "permissions",
                      label: t`File permissions`,
                      icon: <Settings className="h-4 w-4" />,
                      disabled: readOnlyMutationDisabled,
                    },
                    {
                      value: "newFilesPolicy",
                      label: t`New files on this link`,
                      icon: <FilePlus2 className="h-4 w-4" />,
                      disabled: readOnlyMutationDisabled,
                    },
                  );
                }
                opts.push({
                  value: "embed",
                  label: t`Get embed code`,
                  icon: <Link2 className="h-4 w-4" />,
                  disabled: readOnlyMutationDisabled,
                });
                opts.push({
                  value: "assign-tags",
                  label: t`Assign tags`,
                  icon: <Tags className="h-4 w-4" />,
                  disabled: readOnlyMutationDisabled,
                });
                opts.push({
                  type: "separator",
                  id: `${link.id}-archive-sep`,
                });
                opts.push({
                  value: "archive",
                  label: isArchivedView ? t`Unarchive` : t`Archive`,
                  icon: isArchivedView ? (
                    <ArchiveRestore className="h-4 w-4" />
                  ) : (
                    <Archive className="h-4 w-4" />
                  ),
                  disabled: readOnlyMutationDisabled,
                });
                return opts;
              })()}
              onAction={(action) => {
                if (!action) return;
                switch (action) {
                  case "open":
                    openTab({
                      organizationSlug,
                      target: { kind: "link", linkId: link.id },
                      label: toTabLabel(link.name),
                    });
                    break;
                  case "edit":
                    handleEdit(link);
                    break;
                  case "activate":
                    handleToggleActive(link, true);
                    break;
                  case "deactivate":
                    handleToggleActive(link, false);
                    break;
                  case "send-email":
                    advGate.guard(
                      () => setSendInvitationLink(link),
                      "emailInvites",
                    );
                    break;
                  case "change-document":
                    advGate.guard(() => setRetargetLink(link), "linkRetarget");
                    break;
                  case "duplicate":
                    if (fileRequestMode) {
                      advGate.guard(() => handleDuplicate(link.id), "collect");
                    } else {
                      handleDuplicate(link.id);
                    }
                    break;
                  case "index":
                    setIndexDialogLink(link);
                    setIndexOpen(true);
                    break;
                  case "permissions":
                    setPermissionsLink(link);
                    setScrollToNewFiles(false);
                    setIsPermissionsOpen(true);
                    hasPendingPermChangesRef.current = false;
                    break;
                  case "newFilesPolicy":
                    setPermissionsLink(link);
                    setScrollToNewFiles(true);
                    setIsPermissionsOpen(true);
                    hasPendingPermChangesRef.current = false;
                    break;
                  case "embed":
                    setEmbedDialogLink(link);
                    setEmbedOpen(true);
                    break;
                  case "assign-tags":
                    void handleSingleLinkAssignTags(link);
                    break;
                  case "archive":
                    handleArchive(link);
                    break;
                  default:
                    break;
                }
              }}
            />
          </span>
        </TooltipTrigger>
        <TooltipContent>{t`More options`}</TooltipContent>
      </Tooltip>
    </div>
  );
}
