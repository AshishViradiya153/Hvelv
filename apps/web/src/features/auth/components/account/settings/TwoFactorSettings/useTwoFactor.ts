"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLingui } from "@lingui/react/macro";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import * as z from "zod";

import {
  authClient,
  authErrorMessage,
  copyBackupCodes,
  setPendingEnrollment,
  useCurrentUser,
  useLinkedAccounts,
} from "@/features/auth";
import { accountRoutes } from "@/lib/utils/routes/accountRoutes";

export type PasswordValues = { password: string };
type PasswordAction = "enable" | "disable" | "regenerate" | "show-qr";

export function useTwoFactor() {
  const { t, i18n } = useLingui();
  const router = useRouter();
  const {
    data: user,
    isLoading: isLoadingUser,
    refetch: refetchUser,
  } = useCurrentUser();

  const {
    hasCredential,
    error: loadError,
    isLoading: isLoadingAccounts,
  } = useLinkedAccounts(user?.id);

  const twoFactorEnabled = Boolean(
    user && "twoFactorEnabled" in user && user.twoFactorEnabled,
  );

  const passwordSchema = useMemo(
    () =>
      z.object({
        password: z.string().min(1, t`Enter your password.`),
      }),
    [t],
  );

  const passwordForm = useForm<PasswordValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { password: "" },
    mode: "onChange",
  });

  const [isPasswordOpen, setPasswordOpen] = useState(false);
  const passwordActionRef = useRef<PasswordAction | null>(null);
  const busyRef = useRef(false);
  const [pendingAction, setPendingAction] = useState<PasswordAction | null>(
    null,
  );
  const [isDisableConfirmOpen, setDisableConfirmOpen] = useState(false);
  const [isBackupCodesOpen, setBackupCodesOpen] = useState(false);
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [isQrOpen, setQrOpen] = useState(false);
  const [qrUri, setQrUri] = useState("");

  const closePasswordDialog = useCallback(() => {
    setPasswordOpen(false);
    passwordActionRef.current = null;
    passwordForm.reset({ password: "" });
  }, [passwordForm]);

  const openPasswordDialog = useCallback(
    (action: PasswordAction) => {
      passwordActionRef.current = action;
      setPasswordOpen(true);
      passwordForm.reset({ password: "" });
    },
    [passwordForm],
  );

  const runEnable = useCallback(
    async (password?: string): Promise<boolean> => {
      if (!user?.id) {
        toast.error(t`Could not start 2FA setup.`);
        return false;
      }
      const { data, error } = await authClient.twoFactor.enable({
        method: "totp",
        ...(password ? { password } : {}),
      });
      if (error) {
        toast.error(authErrorMessage(error, i18n));
        return false;
      }
      if (data.method !== "totp" || !data.totpURI || !data.backupCodes.length) {
        toast.error(t`Could not start 2FA setup.`);
        return false;
      }
      setPendingEnrollment(user.id, {
        totpURI: data.totpURI,
        backupCodes: data.backupCodes,
      });
      router.push(accountRoutes.twoFactorSetup);
      return true;
    },
    [i18n, router, t, user?.id],
  );

  const runDisable = useCallback(
    async (password?: string): Promise<boolean> => {
      const { error } = await authClient.twoFactor.disable({
        ...(password ? { password } : {}),
      });
      if (error) {
        toast.error(authErrorMessage(error, i18n));
        return false;
      }
      toast.success(t`2FA disabled.`);
      await refetchUser();
      return true;
    },
    [i18n, refetchUser, t],
  );

  const runRegenerateBackupCodes = useCallback(
    async (password?: string): Promise<boolean> => {
      const { data, error } = await authClient.twoFactor.generateBackupCodes({
        ...(password ? { password } : {}),
      });
      if (error) {
        toast.error(authErrorMessage(error, i18n));
        return false;
      }
      if (!data.backupCodes.length) return false;
      setBackupCodes(data.backupCodes);
      setBackupCodesOpen(true);
      toast.success(t`New backup codes ready.`);
      return true;
    },
    [i18n, t],
  );

  const runShowQr = useCallback(
    async (password?: string): Promise<boolean> => {
      const { data, error } = await authClient.twoFactor.getTotpUri({
        ...(password ? { password } : {}),
      });
      if (error) {
        toast.error(authErrorMessage(error, i18n));
        return false;
      }
      if (!data.totpURI) return false;
      setQrUri(data.totpURI);
      setQrOpen(true);
      return true;
    },
    [i18n],
  );

  const runAction = useCallback(
    async (action: PasswordAction, password?: string) => {
      if (busyRef.current) return false;
      busyRef.current = true;
      setPendingAction(action);
      try {
        switch (action) {
          case "enable":
            return await runEnable(password);
          case "disable":
            return await runDisable(password);
          case "regenerate":
            return await runRegenerateBackupCodes(password);
          case "show-qr":
            return await runShowQr(password);
        }
      } finally {
        busyRef.current = false;
        setPendingAction(null);
      }
    },
    [runDisable, runEnable, runRegenerateBackupCodes, runShowQr],
  );

  const startAction = useCallback(
    (action: PasswordAction) => {
      if (busyRef.current) return;
      if (hasCredential) {
        openPasswordDialog(action);
        return;
      }
      void runAction(action);
    },
    [hasCredential, openPasswordDialog, runAction],
  );

  const handlePasswordValid = useCallback(
    async (values: PasswordValues) => {
      const action = passwordActionRef.current;
      if (!action) return;
      const ok = await runAction(action, values.password);
      if (ok) closePasswordDialog();
    },
    [closePasswordDialog, runAction],
  );

  // Memoized so Dialog/Form children don't rebind every render.
  const handlePasswordSubmit = useMemo(
    // eslint-disable-next-line react-hooks/refs -- react-hook-form handleSubmit; form object is stable
    () => passwordForm.handleSubmit(handlePasswordValid),
    [passwordForm, handlePasswordValid],
  );

  const handleCopyBackupCodes = useCallback(
    async (codes: string[]) => {
      const ok = await copyBackupCodes(codes);
      if (ok) toast.success(t`Copied.`);
      else toast.error(t`Could not copy.`);
    },
    [t],
  );

  const handleEnableClick = useCallback(
    () => startAction("enable"),
    [startAction],
  );
  // Confirm first: disabling revokes trust grants, may lock mandated orgs.
  const handleDisableClick = useCallback(() => {
    if (busyRef.current) return;
    setDisableConfirmOpen(true);
  }, []);

  const handleDisableConfirm = useCallback(() => {
    setDisableConfirmOpen(false);
    void startAction("disable");
  }, [startAction]);
  const handleRegenerateClick = useCallback(
    () => startAction("regenerate"),
    [startAction],
  );
  const handleShowQrClick = useCallback(
    () => startAction("show-qr"),
    [startAction],
  );

  return {
    user,
    isLoadingUser,
    twoFactorEnabled,
    hasCredential,
    loadError,
    isLoadingAccounts,
    passwordForm,
    isPasswordOpen,
    isPasswordPending: isPasswordOpen && pendingAction !== null,
    isActionPending: pendingAction !== null,
    isEnabling: pendingAction === "enable",
    isDisabling: pendingAction === "disable",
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
  };
}
