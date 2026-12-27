"use client";

import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import {
  Eye,
  Mail,
  Power,
  PowerOff,
  Settings,
} from "@hvelv/ui/components/icons";

import { lockIcon } from "@/features/billing";

import type { useLinkDetailPage } from "./useLinkDetailPage";

interface LinkDetailActionsProps {
  page: ReturnType<typeof useLinkDetailPage>;
  link?: NonNullable<ReturnType<typeof useLinkDetailPage>["link"]> | undefined;
  isLoading?: boolean | undefined;
}

export function LinkDetailActions({
  page,
  link,
  isLoading = false,
}: LinkDetailActionsProps) {
  const { t } = useLingui();
  const {
    isPending,
    isDataroomLink,
    advGate,
    handlePreview,
    handleToggleActive,
    setIsInviteOpen,
    setIsPermissionsOpen,
  } = page;
  const readOnly = link?.isArchived ?? false;
  const disabled = isLoading || isPending || readOnly;
  const previewDisabled = disabled || !link?.isActive;
  const showPermissions =
    isLoading || Boolean(isDataroomLink && link?.dataRoomId);

  return (
    <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
      <Button
        variant="secondary"
        size="icon"
        icon={<Eye className="h-4 w-4" />}
        aria-label={t`Preview link`}
        tooltip={t`Preview link`}
        onClick={handlePreview}
        disabled={previewDisabled}
        className="sm:hidden"
      />
      <Button
        variant="secondary"
        icon={<Eye className="h-4 w-4" />}
        text={t`Preview`}
        onClick={handlePreview}
        disabled={previewDisabled}
        className="hidden sm:inline-flex"
      />
      <Button
        variant="secondary"
        icon={lockIcon(advGate.locked, <Mail className="h-4 w-4" />)}
        text={t`Send email`}
        onClick={() =>
          advGate.guard(() => setIsInviteOpen(true), "emailInvites")
        }
        disabled={previewDisabled}
        className="hidden sm:inline-flex"
      />
      <Button
        variant="secondary"
        size="icon"
        icon={lockIcon(advGate.locked, <Mail className="h-4 w-4" />)}
        aria-label={t`Send email`}
        tooltip={t`Send email`}
        onClick={() =>
          advGate.guard(() => setIsInviteOpen(true), "emailInvites")
        }
        disabled={previewDisabled}
        className="sm:hidden"
      />
      {showPermissions ? (
        <Button
          variant="secondary"
          icon={<Settings className="h-4 w-4" />}
          text={t`Permissions`}
          onClick={() => setIsPermissionsOpen(true)}
          disabled={disabled}
          className="hidden md:inline-flex"
        />
      ) : null}
      <Button
        variant={link?.isActive ? "outline" : "default"}
        icon={
          link?.isActive ? (
            <PowerOff className="h-4 w-4" />
          ) : (
            <Power className="h-4 w-4" />
          )
        }
        text={link?.isActive ? t`Deactivate` : t`Activate`}
        onClick={() => handleToggleActive(!link?.isActive)}
        disabled={disabled}
        className="hidden sm:inline-flex"
      />
    </div>
  );
}
