"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Trans, useLingui } from "@lingui/react/macro";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import * as z from "zod";

import { formatDisplayDate } from "@hvelv/shared/lib/format";
import { Button } from "@hvelv/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@hvelv/ui/components/card";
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
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@hvelv/ui/components/form";
import { Fingerprint, Trash2 } from "@hvelv/ui/components/icons";
import { EditIcon } from "@hvelv/ui/components/icons/EditIcon";
import { Input } from "@hvelv/ui/components/input";
import { ScrollText } from "@hvelv/ui/components/scrollText";
import { Skeleton } from "@hvelv/ui/components/skeleton";

import { DialogConfirmFooter } from "@/components/common/utils/DialogConfirmFooter";
import { useUserPreferences } from "@/components/providers/UserPreferencesProvider";
import {
  authErrorCode,
  getAuthenticatorName,
  mapPasskeyErrorMessage,
  passkeyClient,
  refreshSession,
  resolvePasskeyRegister,
  signalUnknownPasskey,
  useCurrentUser,
  usePasskeyRegister,
  usePasskeys,
  type PasskeyRecord,
} from "@/features/auth";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import { FACE_ID, PASSKEY, PASSKEYS, TOUCH_ID } from "@/lib/i18n/globalTerms";

type RenamePasskeyValues = { name: string };

function formatPasskeyDate(
  value: Date | string | null | undefined,
  locale: string | undefined,
  timeZone: string,
): string {
  if (value == null) return "-";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "-";
  return formatDisplayDate(d, { locale, timeZone });
}

function PasskeyRow({
  passkey,
  isLoading = false,
  onRename,
  onRemove,
}: {
  passkey?: PasskeyRecord | undefined;
  isLoading?: boolean | undefined;
  onRename: (passkey: PasskeyRecord) => void;
  onRemove: (id: string) => void;
}) {
  const { t } = useLingui();
  const { preferences } = useUserPreferences();
  const timeZone = useResolvedTimezone();
  const addedAt = formatPasskeyDate(
    passkey?.createdAt,
    preferences.language ?? undefined,
    timeZone,
  );
  const lastUsed = passkey?.lastUsedAt
    ? formatPasskeyDate(
        passkey.lastUsedAt,
        preferences.language ?? undefined,
        timeZone,
      )
    : null;
  const providerLabel = passkey ? getAuthenticatorName(passkey.aaguid) : "";
  const metaBits = passkey
    ? [
        passkey.deviceType === "multiDevice" ? t`Synced` : t`This device`,
        passkey.backedUp ? t`Backed up` : null,
        providerLabel,
      ].filter(Boolean)
    : [];

  return (
    <li className="border-border flex flex-col gap-3 border-b px-6 py-4 last:border-b-0 md:grid md:grid-cols-12 md:items-center md:gap-4">
      <div
        className="col-span-4 min-w-0 space-y-0.5"
        aria-busy={isLoading || undefined}
      >
        {isLoading || !passkey ? (
          <>
            <Skeleton className="h-4 w-32" aria-hidden />
            <Skeleton className="h-3 w-24" aria-hidden />
          </>
        ) : (
          <>
            <p className="text-foreground min-w-0 text-sm font-medium">
              <ScrollText>
                {passkey.name?.trim() || providerLabel || PASSKEY}
              </ScrollText>
            </p>
            <p className="text-muted-foreground text-xs">
              <Trans>Added {addedAt}</Trans>
              {lastUsed ? (
                <>
                  {" · "}
                  <Trans>Last used {lastUsed}</Trans>
                </>
              ) : null}
            </p>
            {metaBits.length > 0 ? (
              <p className="text-muted-foreground text-xs">
                {metaBits.join(" · ")}
              </p>
            ) : null}
          </>
        )}
      </div>
      <div className="col-span-8 flex shrink-0 flex-wrap justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isLoading || !passkey}
          onClick={passkey ? () => onRename(passkey) : undefined}
          icon={<EditIcon className="h-4 w-4" />}
          text={t`Rename`}
        />
        <Button
          type="button"
          variant="ghost-destructive-subtle"
          size="sm"
          className="border-destructive/30"
          disabled={isLoading || !passkey}
          onClick={passkey ? () => onRemove(passkey.id) : undefined}
          icon={<Trash2 className="h-4 w-4" />}
          text={t`Remove`}
        />
      </div>
    </li>
  );
}

export function PasskeysSettings() {
  const { t, i18n } = useLingui();
  const { data: user, isLoading: isLoadingUser } = useCurrentUser();

  const {
    passkeys,
    error: loadError,
    isLoading: isLoadingPasskeys,
    refetch,
  } = usePasskeys(user?.id);
  const isLoading = isLoadingUser || (isLoadingPasskeys && !loadError);

  const { register, isRegistering: adding } = usePasskeyRegister();
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isRemovePending, setIsRemovePending] = useState(false);
  const [renamePasskey, setRenamePasskey] = useState<PasskeyRecord | null>(
    null,
  );
  const [isRenamePending, setIsRenamePending] = useState(false);

  const renamePasskeySchema = useMemo(
    () =>
      z.object({
        name: z
          .string()
          .max(128, t`Name is too long.`)
          .refine((s) => s.trim().length > 0, t`Enter a name.`),
      }),
    [t],
  );

  const renameForm = useForm<RenamePasskeyValues>({
    resolver: zodResolver(renamePasskeySchema),
    defaultValues: { name: "" },
    mode: "onChange",
  });

  const defaultNewPasskeyName = useMemo(() => {
    const email = user?.email;
    if (!email) return t`My ${PASSKEY}`;
    const emailLocalPart = email.split("@")[0];
    return t`${PASSKEY} (${emailLocalPart})`;
  }, [user?.email, t]);

  // Sudo prompt: resolves password, or null when cancelled.
  const passwordPromptRef = useRef<((password: string | null) => void) | null>(
    null,
  );
  const [isPasswordPromptOpen, setPasswordPromptOpen] = useState(false);
  const [stepUpPassword, setStepUpPassword] = useState("");

  const promptPassword = useCallback(
    () =>
      new Promise<string | null>((resolve) => {
        passwordPromptRef.current = resolve;
        setStepUpPassword("");
        setPasswordPromptOpen(true);
      }),
    [],
  );

  const settlePasswordPrompt = useCallback((password: string | null) => {
    setPasswordPromptOpen(false);
    passwordPromptRef.current?.(password);
    passwordPromptRef.current = null;
    setStepUpPassword("");
  }, []);

  const handleAddPasskey = useCallback(async () => {
    const result = await register(defaultNewPasskeyName, { promptPassword });
    const outcome = resolvePasskeyRegister(
      result,
      {
        badOrigin: t`Open http://localhost:3000 (not 127.0.0.1).`,
        insecure: t`Use HTTPS or localhost.`,
        unsupported: t`Not supported in this browser.`,
        fallback: t`Could not add ${PASSKEY}.`,
      },
      i18n,
    );
    if (outcome.status === "skipped") return;
    if (outcome.status === "error") {
      toast.error(outcome.message);
      return;
    }
    toast.success(t`${PASSKEY} added.`);
    await refetch();
    // Alerts are server-side (enrollment + deletion hooks).
  }, [defaultNewPasskeyName, i18n, promptPassword, refetch, register, t]);

  const handleDelete = useCallback(
    async (id: string) => {
      setIsRemovePending(true);
      try {
        const credentialID = passkeys?.find((pk) => pk.id === id)?.credentialID;
        let { error } = await passkeyClient().deletePasskey({ id });
        if (authErrorCode(error, "") === "SESSION_NOT_FRESH") {
          const password = await promptPassword();
          if (!password) {
            setDeletingId(null);
            return;
          }
          ({ error } = await passkeyClient().deletePasskey({ id, password }));
        }
        if (error) {
          toast.error(
            mapPasskeyErrorMessage(
              error,
              t`Could not remove ${PASSKEY}.`,
              i18n,
            ),
          );
          return;
        }
        if (credentialID) signalUnknownPasskey(credentialID);
        toast.success(t`${PASSKEY} removed.`);
        setDeletingId(null);
        await refreshSession();
        await refetch();
      } finally {
        setIsRemovePending(false);
      }
    },
    [i18n, passkeys, promptPassword, refetch, t],
  );

  const closeRenameDialog = useCallback(() => {
    setRenamePasskey(null);
    renameForm.reset({ name: "" });
  }, [renameForm]);

  const handleRenameSubmit = renameForm.handleSubmit(async (values) => {
    if (!renamePasskey) return;
    const name = values.name.trim();
    setIsRenamePending(true);
    try {
      const { error } = await passkeyClient().updatePasskey({
        id: renamePasskey.id,
        name,
      });
      if (error) {
        toast.error(
          mapPasskeyErrorMessage(error, t`Could not update ${PASSKEY}.`, i18n),
        );
        return;
      }
      toast.success(t`${PASSKEY} updated.`);
      closeRenameDialog();
      await refetch();
    } finally {
      setIsRenamePending(false);
    }
  });

  const openRename = useCallback(
    (passkeyRecord: PasskeyRecord) => {
      renameForm.reset({
        name: passkeyRecord.name?.trim() || PASSKEY,
      });
      setRenamePasskey(passkeyRecord);
    },
    [renameForm],
  );

  if (!user && !isLoadingUser) {
    return (
      <Card className="gap-0 p-0!">
        <CardHeader className="flex flex-col gap-0 border-b py-2!">
          <CardTitle className="text-base font-medium">{PASSKEYS}</CardTitle>
          <CardDescription className="text-xs">
            <Trans>
              Log in with {FACE_ID}, {TOUCH_ID}, or a security key.
            </Trans>
          </CardDescription>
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
      <div className="space-y-6">
        <Card className="gap-0 p-0!">
          <CardHeader className="flex flex-col gap-0 border-b py-2!">
            <CardTitle className="text-base font-medium">
              <Trans>Add a {PASSKEY}</Trans>
            </CardTitle>
            <CardDescription className="text-xs">
              <Trans>Log in with this device. You can add more than one.</Trans>
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-y-2 border-b px-6 py-4 last:border-none">
            <div className="flex flex-col gap-2 md:grid md:grid-cols-12">
              <div className="col-span-4 flex flex-col gap-2">
                <span className="text-sm font-medium">
                  <Trans>New {PASSKEY}</Trans>
                </span>
                <p className="text-muted-foreground text-xs">
                  <Trans>Protected by your device lock.</Trans>
                </p>
              </div>
              <div className="col-span-8 flex flex-col items-start gap-2">
                <Button
                  type="button"
                  disabled={adding || isLoadingUser}
                  loading={adding}
                  onClick={() => void handleAddPasskey()}
                  text={adding ? t`Adding…` : t`Add ${PASSKEY}`}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="gap-0 p-0!">
          <CardHeader className="flex flex-col gap-0 border-b py-2!">
            <CardTitle className="text-base font-medium">
              <Trans>Your {PASSKEYS}</Trans>
            </CardTitle>
            <CardDescription className="text-xs">
              <Trans>Rename or remove devices anytime.</Trans>
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {loadError && (
              <div className="border-b px-6 py-4">
                <p className="text-destructive text-sm">
                  {loadError instanceof Error
                    ? loadError.message
                    : t`Could not load ${PASSKEYS}.`}
                </p>
              </div>
            )}
            {isLoading || (passkeys && passkeys.length > 0) ? (
              <ul className="flex flex-col" aria-busy={isLoading || undefined}>
                {isLoading
                  ? [0, 1].map((i) => (
                      <PasskeyRow
                        key={`passkey-skeleton-${i}`}
                        isLoading
                        onRename={openRename}
                        onRemove={setDeletingId}
                      />
                    ))
                  : passkeys?.map((passkey) => (
                      <PasskeyRow
                        key={passkey.id}
                        passkey={passkey}
                        onRename={openRename}
                        onRemove={setDeletingId}
                      />
                    ))}
              </ul>
            ) : null}
            {!isLoading && !loadError && passkeys && passkeys.length === 0 && (
              <div className="text-muted-foreground flex flex-col items-center gap-3 px-6 py-12 text-center text-sm">
                <Fingerprint className="text-muted-foreground h-10 w-10" />
                <p>
                  <Trans>No {PASSKEYS} yet.</Trans>
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog
        open={deletingId !== null}
        onOpenChange={(open) => {
          if (!open && !isRemovePending) {
            setDeletingId(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Trash2 className="text-destructive h-5 w-5 shrink-0" />
              <Trans>Remove {PASSKEY}?</Trans>
            </DialogTitle>
            <DialogDescription>
              <Trans>
                You won&apos;t be able to log in with this {PASSKEY} anymore.
                You can add a new one anytime.
              </Trans>
            </DialogDescription>
          </DialogHeader>
          <DialogSection className="pb-2">
            <p className="text-muted-foreground text-sm">
              <Trans>
                This only removes the {PASSKEY} from your account. It does not
                delete the credential from your device or password manager.
              </Trans>
            </p>
          </DialogSection>
          <DialogConfirmFooter
            onCancel={() => setDeletingId(null)}
            onConfirm={() => {
              if (deletingId) void handleDelete(deletingId);
            }}
            isBusy={isRemovePending}
            confirmText={isRemovePending ? t`Removing` : t`Remove ${PASSKEY}`}
            busyText={t`Removing`}
          />
        </DialogContent>
      </Dialog>

      <Dialog
        open={isPasswordPromptOpen}
        onOpenChange={(open) => {
          if (!open) settlePasswordPrompt(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              <Trans>Confirm your password</Trans>
            </DialogTitle>
            <DialogDescription>
              <Trans>
                Adding a passkey needs a recent sign-in. Enter your password to
                continue without signing in again.
              </Trans>
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (stepUpPassword) settlePasswordPrompt(stepUpPassword);
            }}
          >
            <DialogSection className="pb-2">
              <label htmlFor="passkey-step-up-password" className="sr-only">
                <Trans>Password</Trans>
              </label>
              <Input
                id="passkey-step-up-password"
                type="password"
                value={stepUpPassword}
                onChange={(e) => setStepUpPassword(e.target.value)}
                autoComplete="current-password"
                autoFocus
              />
            </DialogSection>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => settlePasswordPrompt(null)}
                text={t`Cancel`}
              />
              <Button
                type="submit"
                disabled={!stepUpPassword}
                text={t`Continue`}
              />
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={renamePasskey !== null}
        onOpenChange={(open) => {
          if (!open && !isRenamePending) {
            closeRenameDialog();
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <EditIcon className="text-foreground h-5 w-5 shrink-0" />
              <Trans>Rename {PASSKEY}</Trans>
            </DialogTitle>
            <DialogDescription>
              <Trans>
                Choose a label you&apos;ll recognize on this device or in your
                password manager (e.g. &quot;Work laptop&quot;).
              </Trans>
            </DialogDescription>
          </DialogHeader>
          <Form {...renameForm}>
            <form
              onSubmit={handleRenameSubmit}
              className="space-y-4"
              noValidate
            >
              <DialogSection>
                <FormField
                  control={renameForm.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        <Trans>Display name</Trans>
                      </FormLabel>
                      <FormControl>
                        <Input
                          placeholder={t`e.g. Work laptop`}
                          autoComplete="off"
                          disabled={isRenamePending}
                          autoFocus
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </DialogSection>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={closeRenameDialog}
                  disabled={isRenamePending}
                  text={t`Cancel`}
                />
                <Button
                  type="submit"
                  disabled={isRenamePending || !renameForm.formState.isValid}
                  loading={isRenamePending}
                  text={isRenamePending ? t`Saving…` : t`Save changes`}
                />
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </>
  );
}
