"use client";

import type { ComponentType } from "react";
import dynamic from "next/dynamic";

import type { PlanKey } from "@hvelv/stripe/catalog";

import { Progress } from "@/features/auth/components/welcome/onboarding/Progress";
import { Step1 } from "@/features/auth/components/welcome/onboarding/Step1";
import { StepPasskey } from "@/features/auth/components/welcome/onboarding/StepPasskey";

import type { TrialHint } from "../welcome/onboarding/plans/recoverTrial";
import { StepMotion } from "./StepMotion";
import { useOnboarding } from "./useOnboarding";

const Step2 = dynamic(
  () =>
    import("@/features/auth/components/welcome/onboarding/Step2").then((m) => ({
      default: m.Step2,
    })),
  { loading: () => null, ssr: false },
);

const Step3Create = dynamic(
  () =>
    import("@/features/auth/components/welcome/onboarding/Step3Create").then(
      (m) => ({
        default: m.Step3Create,
      }),
    ),
  { loading: () => null, ssr: false },
);

const Step4Invite = dynamic(
  () =>
    import("@/features/auth/components/welcome/onboarding/Step4Invite").then(
      (m) => ({
        default: m.Step4Invite,
      }),
    ),
  { loading: () => null, ssr: false },
);

const Step6PrivateS3 = dynamic(
  () =>
    import("@/features/auth/components/welcome/onboarding/Step6PrivateS3").then(
      (m) => ({
        default: m.Step6PrivateS3,
      }),
    ),
  { loading: () => null, ssr: false },
);

export interface PlansStepProps {
  productPath: "document" | "dataroom";
  showAllPlans: boolean;
  onShowAllPlansChange: (showAll: boolean) => void;
  onComplete: (result: {
    planKey: PlanKey;
    productPath: "document" | "dataroom";
  }) => void;
  onBack: () => void;
  billingEnabled?: boolean | undefined;
  initialTrial?: TrialHint | undefined;
}

export function OnboardingPage({
  renderPlansStep: PlansStep,
  billingEnabled,
  initialTrial,
}: {
  renderPlansStep: ComponentType<PlansStepProps>;
  billingEnabled?: boolean | undefined;
  initialTrial?: TrialHint | undefined;
}) {
  const {
    view,
    activeOrgId,
    currentStep,
    selectedChoice,
    selectedPlan,
    completedStep,
    documentId,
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
  } = useOnboarding();

  const choiceOnBack =
    hasPasskey || !isPasskeyStatusKnown ? undefined : handleBack;

  return (
    <div
      className={
        isPlanStep
          ? widePlanStep
            ? "flex w-full items-start justify-center px-0 pt-1 pb-4"
            : "flex items-start justify-center px-4 pt-1 pb-4"
          : "flex items-center justify-center p-4"
      }
    >
      <div
        className={
          isPlanStep && showAllPlans
            ? "w-full max-w-none"
            : isDataroomPlans
              ? "mx-auto w-full max-w-6xl px-3 sm:px-5"
              : "mx-auto w-full max-w-2xl"
        }
      >
        <div className="flex min-h-[min(28rem,70dvh)] flex-col">
          <div
            className={
              currentStep === 3
                ? "relative flex flex-1 flex-col justify-start"
                : "relative flex flex-1 flex-col justify-center"
            }
          >
            {view === "passkey" && (
              <StepMotion stepKey="step-passkey">
                <StepPasskey onContinue={handlePasskeyStepContinue} />
              </StepMotion>
            )}
            {view === "choice" && (
              <StepMotion stepKey="step-1-choice">
                <Step1 onComplete={handleStep1Complete} onBack={choiceOnBack} />
              </StepMotion>
            )}
            {view === "plans" && selectedChoice && (
              <StepMotion stepKey="step-plans">
                <PlansStep
                  key={activeOrgId ?? "no-org"}
                  productPath={selectedChoice}
                  showAllPlans={showAllPlans}
                  onShowAllPlansChange={setShowAllPlans}
                  onComplete={handlePlansComplete}
                  onBack={handleBack}
                  billingEnabled={billingEnabled}
                  initialTrial={initialTrial}
                />
              </StepMotion>
            )}
            {view === "document-invite" && selectedPlan && (
              <StepMotion stepKey="step-4-document-invite">
                <Step4Invite
                  productPath="document"
                  onComplete={() => handleCompletion(5)}
                  onSkip={() => handleCompletion(5)}
                />
              </StepMotion>
            )}
            {view === "document-upload" && (
              <StepMotion stepKey="document-upload">
                <Step2
                  onComplete={(docId) =>
                    handleCompletion(6, { documentId: docId ?? undefined })
                  }
                  onSkip={() => handleCompletion(6)}
                  initialUploadCompleted={
                    completedStep >= 4 && documentId != null
                  }
                  initialDocumentId={documentId}
                />
              </StepMotion>
            )}
            {view === "dataroom-create" && (
              <StepMotion stepKey="step-3-dataroom-create">
                <Step3Create
                  onComplete={(dataroomId) =>
                    handleCompletion(5, { dataroomId })
                  }
                  onSkip={() => handleCompletion(5)}
                />
              </StepMotion>
            )}
            {view === "dataroom-invite" && selectedPlan && (
              <StepMotion stepKey="step-4-dataroom-quickstart">
                <Step4Invite
                  productPath="dataroom"
                  onComplete={() => handleCompletion(6)}
                  onSkip={() => handleCompletion(6)}
                />
              </StepMotion>
            )}
            {view === "private-s3" && (
              <StepMotion stepKey="step-6-private-s3">
                <Step6PrivateS3
                  storageSettingsUrl={storageSettingsUrl}
                  onSkip={handlePrivateS3Skip}
                />
              </StepMotion>
            )}
          </div>

          <Progress
            currentStep={currentStep}
            totalSteps={totalSteps}
            completedStep={completedStep}
          />
        </div>
      </div>
    </div>
  );
}
