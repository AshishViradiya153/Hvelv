"use client";

import { useCallback, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Trans, useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import {
  createGate,
  MAX_TRIAL_WORKSPACES_PER_USER,
  type CreateGate,
} from "@hvelv/stripe/catalog";

import { ConfirmAlertDialog } from "@/components/common/ConfirmAlertDialog";
import type { Organization } from "@/features/auth";
import useOrganizations from "@/features/organization/hooks/org/directory/useOrganizations";
import {
  startOnboarding,
  toOrgGateRows,
} from "@/features/organization/hooks/org/switcher/startOnboarding";
import { useSwitchOrg } from "@/features/organization/hooks/org/switcher/useSwitchOrg";
import { createNewOrganization } from "@/lib/actions/org";
import { orgSettingsUrl } from "@/lib/utils/routes/settingsRoutes";

import type { OrgInput } from "../form/createOrgFromForm";

type Guard = (onAllow: () => void) => void;
type Blocked = Extract<CreateGate, { ok: false }>;

export function useCreateGate() {
  const { t, i18n } = useLingui();
  const router = useRouter();
  const { switchOrg } = useSwitchOrg();
  const { organizations, isPending } = useOrganizations();
  const [blocked, setBlocked] = useState<Blocked | null>(null);

  const rows = useMemo(() => toOrgGateRows(organizations), [organizations]);
  const gate = useMemo(
    () => (isPending ? null : createGate(rows)),
    [isPending, rows],
  );
  const canCreate = gate?.ok ?? false;

  const guard = useCallback<Guard>(
    (onAllow) => {
      if (isPending || !gate) return;

      if (gate.ok) {
        onAllow();
        return;
      }

      setBlocked(gate);
    },
    [gate, isPending],
  );

  const openBilling = useCallback(() => {
    if (!blocked || blocked.reason !== "trial") return;
    const { id, slug } = blocked;
    setBlocked(null);
    void switchOrg(id, slug, false).then((result) => {
      if (!result.success) return;
      router.push(orgSettingsUrl(slug, "billing"));
    });
  }, [blocked, router, switchOrg]);

  const continueSetup = useCallback(() => {
    if (!blocked || blocked.reason !== "setup") return;
    const { id } = blocked;
    setBlocked(null);
    void startOnboarding(id, i18n, { clearProgress: false });
  }, [blocked, i18n]);

  const isSetup = blocked?.reason === "setup";

  const GateDialog: ReactNode = (
    <ConfirmAlertDialog
      open={blocked != null}
      onOpenChange={(open) => {
        if (!open) setBlocked(null);
      }}
      title={isSetup ? t`Finish organization setup` : t`Trial limit reached`}
      description={
        isSetup
          ? t`You have an organization without a plan. Complete setup on that workspace before creating another organization.`
          : t`You already have ${MAX_TRIAL_WORKSPACES_PER_USER} organizations on a free trial. Finish or subscribe on one of them before creating another organization.`
      }
      cancelLabel={<Trans>Close</Trans>}
      confirmLabel={
        isSetup ? <Trans>Continue setup</Trans> : <Trans>View billing</Trans>
      }
      onConfirm={isSetup ? continueSetup : openBilling}
    />
  );

  return { isPending, canCreate, guard, GateDialog };
}

export function useCreateOrg() {
  const { t } = useLingui();
  const [isPending, setIsPending] = useState(false);

  const create = useCallback(
    async (data: OrgInput): Promise<Organization | null> => {
      setIsPending(true);
      try {
        const result = await createNewOrganization(data);
        if (!result.success) {
          toast.error(result.error);
          return null;
        }
        return result.data;
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : t`An unexpected error occurred creating the organization`,
        );
        return null;
      } finally {
        setIsPending(false);
      }
    },
    [t],
  );

  return { create, isPending };
}
