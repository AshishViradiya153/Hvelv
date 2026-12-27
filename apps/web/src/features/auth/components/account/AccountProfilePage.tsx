"use client";

import { useMemo, useState, useTransition } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { Button } from "@hvelv/ui/components/button";
import { Card, CardContent } from "@hvelv/ui/components/card";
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
  DeleteDangerZone,
  SelectField,
  SettingsField,
} from "@/components/common/settings";
import { useCurrentUser } from "@/features/auth/hooks/useSessionContext";
import { changeEmail } from "@/features/auth/shared/core/authClient.ts";
import { getAbsoluteUrl } from "@/features/auth/shared/flows/safeRedirect.ts";
import { authErrorMessage } from "@/features/auth/shared/messages/betterAuthMessages.ts";
import {
  useActiveOrganization,
  useOrganizations,
} from "@/features/organization";
import { useDeleteAccount } from "@/hooks/deletion/useDeleteActions";
import { updateUser } from "@/lib/actions/user";
import { EMAIL } from "@/lib/i18n/globalTerms";

import { AccountPageLayout } from "./AccountPageLayout";
import { AvatarUploadField } from "./settings/AvatarUploadField";

export function AccountProfilePage() {
  const { t, i18n } = useLingui();
  const deleteAccount = useDeleteAccount();
  const { data: user, isLoading: isLoadingUser, patchUser } = useCurrentUser();
  const { activeOrganization } = useActiveOrganization();
  const { organizations, isPending: isOrganizationsPending } =
    useOrganizations();
  const [isChangingEmail, startEmailChange] = useTransition();
  const [isEmailChangeOpen, setEmailChangeOpen] = useState(false);
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [emailFieldKey, setEmailFieldKey] = useState(0);

  const defaultOrganizationOptions = useMemo(() => {
    return organizations.map((org) => ({
      label: org.name,
      value: org.id,
    }));
  }, [organizations]);

  if (!user && !isLoadingUser) {
    return (
      <AccountPageLayout
        title={t`Profile`}
        subtitle={t`Manage your profile settings`}
      >
        <Card>
          <CardContent>
            <p className="text-muted-foreground text-sm">
              <Trans>User not found.</Trans>
            </p>
          </CardContent>
        </Card>
      </AccountPageLayout>
    );
  }

  const handleUpdateName = async (data: { value: string | boolean }) => {
    if (!user) return { success: false };
    const name = data.value as string;
    const result = await updateUser({ name });

    if (result.success) {
      patchUser({ name });
    }

    return result;
  };

  const handleUpdateEmail = async (data: { value: string | boolean }) => {
    if (!user) return { success: false };
    const newEmail = (data.value as string).trim().toLowerCase();

    if (!newEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
      return {
        success: false,
        error: t`Please enter a valid ${EMAIL} address`,
      };
    }

    if (user.email && newEmail === user.email.toLowerCase()) {
      return {
        success: false,
        error: t`This is already your current ${EMAIL} address`,
      };
    }

    setPendingEmail(newEmail);
    setEmailChangeOpen(true);
    return { success: false, suppressErrorToast: true };
  };

  const handleConfirmEmailChange = async () => {
    if (!pendingEmail) return;
    setEmailChangeOpen(false);

    startEmailChange(async () => {
      try {
        const callbackURL = getAbsoluteUrl("/account/profile");

        const result = await changeEmail({
          newEmail: pendingEmail,
          callbackURL,
        });

        if (result.error) {
          toast.error(authErrorMessage(result.error, i18n));
          return;
        }

        toast.success(
          t`Verification ${EMAIL} sent to ${pendingEmail}. Please check your inbox to confirm the change.`,
        );
      } catch (error) {
        console.error("Error changing email:", error);
        toast.error(authErrorMessage(error, i18n));
      } finally {
        setPendingEmail(null);
        setEmailFieldKey((key) => key + 1);
      }
    });
  };

  const handleCancelEmailChange = () => {
    setEmailChangeOpen(false);
    setPendingEmail(null);
    setEmailFieldKey((key) => key + 1);
  };

  const handleUpdateImage = async (imageUrl: string) => {
    if (!user) return { success: false };
    const result = await updateUser({
      image: imageUrl,
    });

    if (result.success) {
      patchUser({ image: imageUrl });
    }

    return result;
  };

  const handleDeleteImage = async () => {
    if (!user) return;
    const result = await updateUser({
      image: "",
    });

    if (result.success) {
      patchUser({ image: null });
    } else {
      toast.error(result.error || t`Failed to remove profile photo`);
    }
  };

  const handleDefaultWorkspace = async (value: string | null) => {
    if (!user) return { success: false };
    const result = await updateUser({
      lastActiveOrganizationId: value,
    });

    if (result.success) {
      patchUser({ lastActiveOrganizationId: value });
    }

    return result;
  };

  const orgSlugForUploads = activeOrganization?.slug ?? "current";

  return (
    <>
      <AccountPageLayout
        title={t`Profile`}
        subtitle={t`Manage your profile settings`}
      >
        <div className="space-y-6">
          <SettingsField
            title={t`Name`}
            description={t`Your display name. This will be visible to other members.`}
            onSubmit={handleUpdateName}
            defaultValue={user?.name ?? ""}
            type="text"
            placeholder={t`e.g., James Mahy`}
            maxLength={255}
            helpText={t`Max 255 characters.`}
            isLoading={isLoadingUser}
          />

          <SettingsField
            key={emailFieldKey}
            title={EMAIL}
            description={t`Your ${EMAIL} address. This is used for login and notifications. Changing your ${EMAIL} will require verification.`}
            onSubmit={handleUpdateEmail}
            defaultValue={user?.email ?? ""}
            type="text"
            placeholder={t`e.g., john@example.com`}
            maxLength={255}
            helpText={t`A verification ${EMAIL} will be sent to your new address.`}
            disabled={isChangingEmail}
            isLoading={isLoadingUser}
          />

          <AvatarUploadField
            title={t`Profile Image`}
            description={t`Your profile picture. This will be visible to other members.`}
            onSubmit={handleUpdateImage}
            onDelete={handleDeleteImage}
            defaultValue={user?.image ?? ""}
            organizationId={user?.id ?? ""}
            organizationSlug={orgSlugForUploads}
            maxSizeMB={4}
            helpText={t`Max 4MB. Recommended: 200×200px, PNG or JPG.`}
            isLoading={isLoadingUser}
          />

          <SelectField
            title={t`Default Workspace`}
            description={t`The workspace that will be selected by default when you log in.`}
            onSubmit={handleDefaultWorkspace}
            defaultValue={user?.lastActiveOrganizationId || null}
            options={defaultOrganizationOptions}
            placeholder={t`Select default workspace`}
            helpText={t`This workspace will be automatically selected when you log in.`}
            isLoading={isLoadingUser || isOrganizationsPending}
          />

          <DeleteDangerZone
            target="account"
            title={t`Danger Zone`}
            description={t`Permanently delete your account and personal data (profile, sessions, passkeys, and preferences). Delete or transfer ownership of organizations you own first. This cannot be undone.`}
            actionLabel={t`Delete Account`}
            onAction={deleteAccount}
            confirmText={t`This signs you out and removes your personal data. This cannot be undone.`}
            isLoading={isLoadingUser}
          />
        </div>
      </AccountPageLayout>

      <Dialog
        open={isEmailChangeOpen}
        onOpenChange={(open) => {
          if (!open) handleCancelEmailChange();
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              <Trans>Confirm {EMAIL} Change</Trans>
            </DialogTitle>
            <DialogDescription>
              <Trans>
                Are you sure you want to change your {EMAIL} address?
              </Trans>
            </DialogDescription>
          </DialogHeader>

          <DialogSection className="pb-4">
            <div className="space-y-2">
              <div>
                <p className="text-muted-foreground text-sm">
                  <Trans>Current {EMAIL}:</Trans>
                </p>
                <p className="text-foreground font-medium">{user?.email}</p>
              </div>
              <div>
                <p className="text-muted-foreground text-sm">
                  <Trans>New {EMAIL}:</Trans>
                </p>
                <p className="text-foreground font-medium">{pendingEmail}</p>
              </div>
              <p className="text-muted-foreground mt-4 text-sm">
                <Trans>
                  A verification {EMAIL} will be sent to{" "}
                  <strong className="text-foreground">{pendingEmail}</strong>.
                  You must verify the new {EMAIL} address before it becomes
                  active.
                </Trans>
              </p>
            </div>
          </DialogSection>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={handleCancelEmailChange}
              disabled={isChangingEmail}
              text={t`Cancel`}
            />
            <Button
              onClick={handleConfirmEmailChange}
              disabled={isChangingEmail}
              text={
                isChangingEmail ? t`Sending` : t`Send Verification ${EMAIL}`
              }
            />
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
