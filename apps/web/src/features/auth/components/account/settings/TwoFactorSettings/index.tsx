"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@hvelv/ui/components/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@hvelv/ui/components/dialog";

import { DialogConfirmFooter } from "@/components/common/utils/DialogConfirmFooter";

import { BackupCodesDialog } from "./BackupCodesDialog";
import { PasswordConfirmDialog } from "./PasswordConfirmDialog";
import { QrCodeDialog } from "./QrCodeDialog";
import { TwoFactorStatusCard } from "./TwoFactorStatusCard";
import { useTwoFactor } from "./useTwoFactor";

export function TwoFactorSettings() {
  const { t } = useLingui();
  const {
    user,
    isLoadingUser,
    twoFactorEnabled,
    hasCredential,
    loadError,
    isLoadingAccounts,
    passwordForm,
    isPasswordOpen,
    isPasswordPending,
    isActionPending,
    isEnabling,
    isDisabling,
    isDisableConfirmOpen,
    setDisableConfirmOpen,
    handleDisableConfirm,
    isBackupCodesOpen,
    backupCodes,
    isQrOpen,
    qrUri,
    setBackupCodesOpen,
    setQrOpen,
    closePasswordDialog,
    setPasswordOpen,
    handleEnableClick,
    handleDisableClick,
    handleRegenerateClick,
    handleShowQrClick,
    handlePasswordSubmit,
    handleCopyBackupCodes,
  } = useTwoFactor();

  if (!user && !isLoadingUser) {
    return (
      <Card className="gap-0 p-0!">
        <CardHeader className="flex flex-col gap-0 border-b py-2!">
          <CardTitle className="text-base font-medium">
            <Trans>Two-factor authentication</Trans>
          </CardTitle>
        </CardHeader>
        <CardContent className="px-6 py-4">
          <p className="text-muted-foreground text-sm">
            <Trans>You must be logged in.</Trans>
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <TwoFactorStatusCard
        flags={{
          twoFactorEnabled,
          hasCredential,
          isLoadingAccounts,
          isActionPending,
          isEnabling,
          isDisabling,
        }}
        loadError={loadError}
        isLoading={isLoadingUser}
        onEnable={handleEnableClick}
        onDisable={handleDisableClick}
        onRegenerate={handleRegenerateClick}
        onShowQr={handleShowQrClick}
      />

      <Dialog
        open={isDisableConfirmOpen}
        onOpenChange={(open) => {
          if (!open) setDisableConfirmOpen(false);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              <Trans>Disable two-factor authentication?</Trans>
            </DialogTitle>
            <DialogDescription>
              <Trans>
                Your account will only need your password or passkey to sign in,
                and every trusted device will be signed out of the two-factor
                step. If your organization requires two-factor authentication,
                you will lose access to it until you enable two-factor
                authentication again.
              </Trans>
            </DialogDescription>
          </DialogHeader>
          <DialogConfirmFooter
            onCancel={() => setDisableConfirmOpen(false)}
            onConfirm={handleDisableConfirm}
            isBusy={isDisabling}
            confirmText={t`Disable`}
            busyText={t`Disabling`}
          />
        </DialogContent>
      </Dialog>

      <PasswordConfirmDialog
        open={isPasswordOpen}
        isPasswordPending={isPasswordPending}
        form={passwordForm}
        onSubmit={handlePasswordSubmit}
        onOpenChange={(open) => {
          if (!open) closePasswordDialog();
          else setPasswordOpen(true);
        }}
      />

      <BackupCodesDialog
        open={isBackupCodesOpen}
        codes={backupCodes}
        onCopy={handleCopyBackupCodes}
        onOpenChange={setBackupCodesOpen}
      />

      <QrCodeDialog open={isQrOpen} qrUri={qrUri} onOpenChange={setQrOpen} />
    </>
  );
}
