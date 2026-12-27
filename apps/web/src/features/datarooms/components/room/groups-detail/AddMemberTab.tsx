"use client";

import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { formatAccessList } from "@hvelv/shared/lib/accessList";
import { Card, CardContent } from "@hvelv/ui/components/card";

import { SettingsField } from "@/components/common/settings/SettingsField";
import { useGroup, useGroupActions } from "@/features/sharing";

interface AddMemberTabProps {
  groupId: string;
  dataRoomId: string;
  organizationSlug: string;
  organizationId: string;
  readOnly?: boolean | undefined;
}

export function AddMemberTab({
  groupId,
  organizationSlug,
  organizationId,
  readOnly = false,
}: AddMemberTabProps) {
  const { i18n, t } = useLingui();
  const { group, isPending: groupIsPending } = useGroup({
    organizationSlug,
    organizationId,
    groupId,
  });
  const { update, addMembers } = useGroupActions({
    organizationSlug,
    organizationId,
  });
  const currentMembersText = formatAccessList(group?.allowList ?? []);
  const allowForEveryone = group?.allowForEveryone ?? false;

  if (!groupIsPending && !group) {
    return (
      <Card>
        <CardContent className="p-6">
          <p className="text-muted-foreground text-sm">{t`Group not found.`}</p>
        </CardContent>
      </Card>
    );
  }

  const handleAllowForEveryone = async (data: { value: boolean }) => {
    const result = await update({
      groupId,
      allowForEveryone: data.value,
    });

    return result;
  };

  const handleAddMembers = async (data: { value: string }) => {
    const emailsText = data.value || "";
    const result = await addMembers({
      groupId,
      emails: emailsText,
    });

    if (result.success) {
      const { added, removed, skipped, errors } = result.data;

      const invalidEntries = errors.filter((e) =>
        e.includes("Invalid format (skipped)"),
      );
      const otherErrors = errors.filter(
        (e) => !e.includes("Invalid format (skipped)"),
      );

      const messages: string[] = [];

      if (added > 0 || removed > 0) {
        const invalidCount = invalidEntries.length;
        const parts: string[] = [];
        if (added > 0) {
          parts.push(
            i18n._(
              plural(added, {
                one: "# member or domain added or updated",
                other: "# members or domains added or updated",
              }),
            ),
          );
        }
        if (removed > 0) {
          parts.push(t`${removed} removed`);
        }
        if (invalidCount > 0) {
          parts.push(
            i18n._(
              plural(invalidCount, {
                one: "# invalid entry was skipped",
                other: "# invalid entries were skipped",
              }),
            ),
          );
        }
        messages.push(parts.join(", "));
      } else if (skipped > 0) {
        const invalidCount = invalidEntries.length;
        if (invalidCount > 0) {
          const invalidSkipped = i18n._(
            plural(invalidCount, {
              one: "# invalid entry was skipped",
              other: "# invalid entries were skipped",
            }),
          );
          messages.push(t`All entries already in group, ${invalidSkipped}`);
        } else {
          messages.push(t`All entries already in group`);
        }
      }

      if (messages.length > 0) {
        toast.success(messages.join(". "));
      }

      if (invalidEntries.length > 0) {
        const invalidItems = invalidEntries
          .map((e) => e.replace(": Invalid format (skipped)", ""))
          .slice(0, 5);
        const invalidItemsText = invalidItems.join(", ");
        const remainingInvalid = invalidEntries.length - 5;
        toast.warning(
          remainingInvalid > 0
            ? t`Invalid entries skipped: ${invalidItemsText} and ${remainingInvalid} more`
            : t`Invalid entries skipped: ${invalidItemsText}`,
        );
      }

      if (otherErrors.length > 0) {
        const otherErrorsText = otherErrors.slice(0, 3).join(", ");
        const remainingErrors = otherErrors.length - 3;
        toast.error(
          remainingErrors > 0
            ? t`Some errors occurred: ${otherErrorsText} and ${remainingErrors} more`
            : t`Some errors occurred: ${otherErrorsText}`,
        );
      }

      return { success: true };
    }

    return {
      success: false,
      error: result.error || t`Failed to update members`,
    };
  };

  return (
    <div className="space-y-6" aria-busy={groupIsPending || undefined}>
      <SettingsField
        title={t`Allow all members`}
        description={t`When enabled, anyone with access to group links can join this group. When disabled, only explicitly added viewers can access group links.`}
        onSubmit={handleAllowForEveryone}
        defaultValue={allowForEveryone}
        type="toggle"
        disabled={readOnly}
        isLoading={groupIsPending}
      />

      <SettingsField
        title={t`Members`}
        description={
          allowForEveryone
            ? t`All members are allowed. Anyone with access to group links can join this group.`
            : t`Add email addresses or domains. Press Enter after each entry, or paste a comma-separated list.`
        }
        onSubmit={handleAddMembers}
        defaultValue={currentMembersText}
        type="accessList"
        placeholder={
          allowForEveryone
            ? t`All members are allowed. Disable 'Allow all members' to add specific members.`
            : t`user@example.com or @example.com`
        }
        helpText={
          allowForEveryone
            ? t`Disable 'Allow all members' to add specific members.`
            : t`Domains use @ prefix (e.g. @example.com). Remove entries to remove members.`
        }
        disabled={readOnly || allowForEveryone}
        isLoading={groupIsPending}
      />
    </div>
  );
}
