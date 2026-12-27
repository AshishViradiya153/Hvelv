"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useLingui } from "@lingui/react/macro";

import type { PlanKey } from "@hvelv/stripe/catalog";

import { useWelcomeLayout } from "@/features/auth/components/welcome/LayoutClient";
import { usePasskeys } from "@/features/auth/hooks/usePasskeys";
import {
  useActiveOrganizationId,
  useSessionContext,
} from "@/features/auth/hooks/useSessionContext";
import { isOwner } from "@/features/auth/shared/roles";
import {
  clampOnboardingStep,
  clearOnboard,
  ONBOARD_KEY,
  onboardingSteps,
  onboardingView,
} from "@/features/billing";
import {
  activateOrg,
  useActiveOrganization,
  useOrganizations,
} from "@/features/organization";
import { useLocalStorageQuery } from "@/hooks/query/useLocalStorage";
import { finishNav, startNav } from "@/lib/navigation/navigationProgress";
import { roomUrlBySlug } from "@/lib/utils/routes/dataroomRoutes";

type OnboardingChoice = "dataroom" | "document" | null;

interface ProgressState {
  step: number;
  choice: OnboardingChoice;
  completedStep: number;
  organizationId?: string | null | undefined;
  selectedPlan?: PlanKey | null | undefined;
  documentId?: string | null | undefined;
  dataroomId?: string | null | undefined;
}

const INITIAL_PROGRESS: ProgressState = {
  step: 1,
  choice: null,
  completedStep: 0,
  organizationId: null,
  selectedPlan: null,
  documentId: null,
  dataroomId: null,
};

export function useOnboarding() {
  const { t } = useLingui();
  const router = useRouter();
  const { activeOrganization } = useActiveOrganization();
  const { data: sessionOrganizationId } = useActiveOrganizationId();
  const { organizations, isPending: isOrgsPending } = useOrganizations();
  const activeOrgId = sessionOrganizationId ?? activeOrganization?.id;
  const activeOrgSlug =
    organizations.find((org) => org.id === activeOrgId)?.slug ??
    activeOrganization?.slug;
  const [progress, setProgress] = useLocalStorageQuery<ProgressState>(
    ONBOARD_KEY,
    INITIAL_PROGRESS,
  );

  const didInit = useRef(false);
  const skipNavFinish = useRef(true);
  const [storageReady, setStorageReady] = useState(false);

  const { user, isLoading: isSessionLoading } = useSessionContext();
  const { hasPasskey, isLoading: isPasskeysLoading } = usePasskeys(user?.id);
  const isPasskeyStatusKnown = !isSessionLoading && !isPasskeysLoading;

  const resetProgress = useCallback(() => {
    setProgress((prev) => ({
      ...INITIAL_PROGRESS,
      organizationId: prev.organizationId,
    }));
  }, [setProgress]);

  useEffect(() => {
    if (didInit.current) return;
    didInit.current = true;
    setStorageReady(true);
  }, []);

  // Self-heal missing active org: activate OWNER/sole org, then reload.
  const healAttempted = useRef(false);
  useEffect(() => {
    if (healAttempted.current || isSessionLoading || isOrgsPending) return;
    if (activeOrgId || organizations.length === 0) return;
    const target =
      organizations.find((org) => isOwner(org.role)) ??
      (organizations.length === 1 ? organizations[0] : undefined);
    if (!target) return;
    healAttempted.current = true;
    void activateOrg(
      target.id,
      t`Could not activate your organization. Please sign in again.`,
    ).then((ok) => {
      if (ok) window.location.reload();
    });
  }, [activeOrgId, isOrgsPending, isSessionLoading, organizations, t]);

  useEffect(() => {
    if (!storageReady) return;
    const organizationId = activeOrgId ?? null;
    if (!organizationId || progress.organizationId === organizationId) return;
    setProgress(
      progress.organizationId
        ? { ...INITIAL_PROGRESS, organizationId }
        : { ...progress, organizationId },
    );
  }, [storageReady, activeOrgId, progress, setProgress]);

  useEffect(() => {
    if (!storageReady || !isPasskeyStatusKnown || !hasPasskey) return;
    if (progress.step !== 1) return;
    setProgress((prev) =>
      prev.step === 1
        ? { ...prev, step: 2, completedStep: Math.max(prev.completedStep, 1) }
        : prev,
    );
  }, [
    hasPasskey,
    isPasskeyStatusKnown,
    progress.step,
    setProgress,
    storageReady,
  ]);

  const currentStep = progress.step;
  const selectedChoice = progress.choice;
  const completedStep = progress.completedStep;
  const selectedPlan = progress.selectedPlan ?? null;
  const view = onboardingView(currentStep, selectedChoice, selectedPlan);

  useEffect(() => {
    if (skipNavFinish.current) {
      skipNavFinish.current = false;
      return;
    }
    const id = window.setTimeout(() => finishNav(), 0);
    return () => window.clearTimeout(id);
  }, [view, currentStep]);

  useEffect(() => {
    if (view !== null) return;
    resetProgress();
  }, [view, resetProgress]);
  const isPlanStep = currentStep === 3;
  const [showAllPlans, setShowAllPlans] = useState(false);
  const { setLayoutW } = useWelcomeLayout();
  const isDataroomPlans = isPlanStep && selectedChoice === "dataroom";
  const widePlanStep = isPlanStep && (showAllPlans || isDataroomPlans);

  useEffect(() => {
    if (!isPlanStep) {
      setLayoutW("md");
      return () => setLayoutW("md");
    }
    if (showAllPlans) setLayoutW("full");
    else if (selectedChoice === "dataroom") setLayoutW("xl");
    else setLayoutW("lg");
    return () => setLayoutW("md");
  }, [isPlanStep, showAllPlans, selectedChoice, setLayoutW]);

  const totalSteps = onboardingSteps(
    selectedChoice ?? "document",
    selectedPlan,
  );
  const planCompleted = completedStep >= 3;

  useEffect(() => {
    const clamped = clampOnboardingStep(currentStep, totalSteps, planCompleted);
    if (clamped !== currentStep) {
      setProgress((prev) => ({ ...prev, step: clamped }));
    }
  }, [planCompleted, currentStep, totalSteps, setProgress]);

  const handlePasskeyStepContinue = useCallback(() => {
    startNav();
    setProgress((prev) => ({
      ...prev,
      step: 2,
      completedStep: 1,
    }));
  }, [setProgress]);

  const handleStep1Complete = useCallback(
    (choice: "dataroom" | "document") => {
      startNav();
      setShowAllPlans(false);
      setProgress((prev) => ({
        ...prev,
        step: 3,
        choice,
        completedStep: 2,
        selectedPlan: null,
        documentId: null,
        dataroomId: null,
      }));
    },
    [setProgress],
  );

  const handlePlansComplete = useCallback(
    (result: { planKey: PlanKey; productPath: "document" | "dataroom" }) => {
      startNav();
      setShowAllPlans(false);
      setProgress((prev) => ({
        ...prev,
        step: 4,
        completedStep: 3,
        choice: result.productPath,
        selectedPlan: result.planKey,
      }));
    },
    [setProgress],
  );

  const handleCompletion = useCallback(
    (nextStep: number, additionalState: Partial<ProgressState> = {}) => {
      startNav();
      setProgress((prev) => ({
        ...prev,
        step: nextStep,
        completedStep: nextStep - 1,
        ...additionalState,
      }));
    },
    [setProgress],
  );

  const handleBack = useCallback(() => {
    if (currentStep <= 1 || planCompleted) return;

    setShowAllPlans(false);

    if (currentStep === 2) {
      startNav();
      resetProgress();
      return;
    }

    if (currentStep === 3 || currentStep === 6) {
      startNav();
      setProgress((prev) => ({ ...prev, step: currentStep - 1 }));
    }
  }, [currentStep, planCompleted, resetProgress, setProgress]);

  const handlePrivateS3Skip = useCallback(() => {
    const target = !activeOrgSlug
      ? "/organizations"
      : selectedChoice === "dataroom" && progress.dataroomId
        ? roomUrlBySlug(activeOrgSlug, progress.dataroomId)
        : `/organization/${activeOrgSlug}`;
    startNav();
    clearOnboard();
    router.replace(target);
  }, [activeOrgSlug, progress.dataroomId, router, selectedChoice]);

  const storageSettingsUrl = activeOrgSlug
    ? `/organization/${activeOrgSlug}/settings/storage`
    : "/organizations";

  return {
    view,
    activeOrgId,
    currentStep,
    selectedChoice,
    selectedPlan,
    completedStep,
    documentId: progress.documentId ?? null,
    isPlanStep,
    isDataroomPlans,
    widePlanStep,
    showAllPlans,
    setShowAllPlans,
    totalSteps,
    hasPasskey,
    isPasskeyStatusKnown,
    handlePasskeyStepContinue,
    handleStep1Complete,
    handlePlansComplete,
    handleCompletion,
    handlePrivateS3Skip,
    storageSettingsUrl,
    handleBack,
  };
}
