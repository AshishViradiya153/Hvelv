"use client";

import "@/styles/uppy.css";

import dynamic from "next/dynamic";

import { Button } from "@hvelv/ui/components/button";
import { Spinner } from "@hvelv/ui/components/spinner";

import { DocProgressBar } from "@/features/documents";
import { dashboardProps } from "@/hooks/upload/dashboardProps";

import { useOnboardingUpload } from "./hooks/useOnboardingUpload";
import { StepError } from "./StepError";
import { SuccessCard } from "./SuccessCard";

const Dashboard = dynamic(() => import("@uppy/react/dashboard"), {
  ssr: false,
});

interface Step2Props {
  onComplete: (documentId?: string | null) => void;
  onSkip: () => void;
  initialUploadCompleted?: boolean | undefined;
  initialDocumentId?: string | null | undefined;
}

export function Step2({
  onComplete,
  onSkip,
  initialUploadCompleted = false,
  initialDocumentId = null,
}: Step2Props) {
  const {
    messages,
    uppy,
    uppyLocale,
    uppyTheme,
    uploadNote,
    document,
    versionId,
    hasUploadedFiles,
    hasFiles,
    isUploading,
    uploadCompleted,
    uploadError,
    documentError,
    refetchDocument,
    LimitDialog,
    handleSampleFile,
    handleClearUpload,
    handleContinue,
    skip,
    markUploaded,
  } = useOnboardingUpload({
    onComplete,
    onSkip,
    initialUploadCompleted,
    initialDocumentId,
  });

  return (
    <div className="space-y-6">
      <div className="text-center">
        <h1 className="text-foreground mb-2 text-3xl font-semibold">
          {messages.uploadDocumentTitle}
        </h1>
        <p className="text-muted-foreground text-sm">
          {messages.uploadDocumentDescription}
        </p>
      </div>

      {!hasUploadedFiles ? (
        <div key="upload-interface">
          {uploadError ? (
            <StepError message={uploadError} className="mb-4" />
          ) : null}
          <Dashboard
            {...dashboardProps({ fileManagerSelectionType: "files" })}
            uppy={uppy}
            note={uploadNote}
            theme={uppyTheme}
            locale={uppyLocale}
            height={340}
          />

          {uploadCompleted ? (
            <div className="mt-6 border-t pt-6">
              <div className="mb-3">
                <h3 className="text-foreground text-sm font-medium">
                  {messages.processingDocument}
                </h3>
                <p className="text-muted-foreground mt-1 text-xs">
                  {messages.processingDocumentWait}
                </p>
              </div>
              {versionId && document?.processing?.shouldShow ? (
                <DocProgressBar versionId={versionId} onDone={markUploaded} />
              ) : documentError ? (
                <div className="space-y-4">
                  <StepError message={messages.failedLoadDocument} />
                  <div className="flex justify-center">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => void refetchDocument()}
                      text={messages.retry}
                    />
                  </div>
                </div>
              ) : (
                <div className="flex justify-center py-2">
                  <Spinner className="text-muted-foreground h-5 w-5" />
                </div>
              )}
            </div>
          ) : null}
        </div>
      ) : (
        <div key="upload-success">
          <SuccessCard
            title={messages.documentsUploadedTitle}
            description={messages.uploadedDescription}
            action={
              <div>
                <Button
                  autoFocus
                  onClick={handleContinue}
                  text={messages.continue}
                />
              </div>
            }
          />
        </div>
      )}

      <div className="flex justify-center gap-3">
        {!isUploading && !uploadCompleted && (
          <>
            {hasFiles && (
              <div>
                <Button
                  onClick={handleClearUpload}
                  variant="outline"
                  className="text-muted-foreground"
                  text={messages.clearUpload}
                />
              </div>
            )}
            <div>
              <Button
                onClick={handleSampleFile}
                variant="outline"
                className="text-muted-foreground"
                text={messages.useSampleFile}
              />
            </div>
            <div>
              <Button
                onClick={skip}
                variant="ghost"
                className="text-muted-foreground"
                text={messages.skipForNow}
              />
            </div>
          </>
        )}
      </div>
      {LimitDialog}
    </div>
  );
}
