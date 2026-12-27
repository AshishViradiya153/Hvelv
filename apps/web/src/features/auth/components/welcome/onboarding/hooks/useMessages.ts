"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import { useUppyLocale as uppyLocale } from "@/lib/utils/upload/uppyLocale";

export function useMessages() {
  const { t } = useLingui();

  return useMemo(() => {
    const documentShareDescription = t`Upload and share documents instantly with secure links.`;

    return {
      continue: t`Continue`,
      back: t`Back`,
      skipForNow: t`Skip For Now`,
      retry: t`Retry`,
      teamLoadFailed: t`Could not load your team. Check your connection and try again.`,
      organizationNotFound: t`Organization not found`,
      dataroomNameRequired: t`Dataroom name is required`,
      failedCreateDataroom: t`Failed to create dataroom`,

      emailAlreadyInList: t`This email is already in the list`,

      roleAdmin: t`Admin`,
      roleMember: t`Member`,
      selectRole: t`Select role`,
      sent: t`Sent`,
      removeInvitee: t`Remove invitee`,
      sending: t`Sending...`,
      addMember: t`Add Member`,
      teamMembers: t`Team Members`,
      noMembersAddedYet: t`No members added yet`,
      addMemberEmptyHint: t`Click "Add Member" to invite team members.`,
      sendInvitations: t`Send Invitations`,
      inviteTeamTitle: t`Invite Team Members`,
      inviteTeamDescription: (
        productPath: "document" | "dataroom" = "dataroom",
      ) =>
        productPath === "document"
          ? t`Invite team members to collaborate on your documents`
          : t`Invite team members to collaborate on your dataroom`,
      emailPlaceholder: t`colleague@example.com`,
      passkeyStepTitle: t`Add a passkey`,
      passkeyStepDescription: t`Log in faster with Face ID, Touch ID, or your device PIN, no password or email code needed. You can skip and do this later in settings.`,
      loading: t`Loading…`,
      signInRequiredPasskey: t`You need to be logged in to add a passkey. Refresh the page or log in again.`,
      addingPasskey: t`Adding…`,
      addPasskey: t`Add passkey`,
      passkeyHttpsRequired: t`Passkeys need HTTPS (or localhost).`,
      passkeyNotSupported: t`Passkeys are not supported in this browser.`,
      couldNotAddPasskey: t`Could not add passkey.`,
      passkeyAdded: t`Passkey added. You can use it to log in next time.`,
      defaultPasskeyName: t`My passkey`,
      passkeyName: (localPart: string) => t`Passkey (${localPart})`,
      choiceTitle: t`How would you like to get started?`,
      choiceDescription: t`Pick a workflow. You’ll choose a plan and start a free trial next.`,
      shareDocumentTitle: t`Share Document`,
      shareDocumentDescription: documentShareDescription,
      createDataroomTitle: t`Create Dataroom`,
      createDataroomDescription: t`Organize documents in a secure workspace with access control.`,
      uploadDocumentTitle: t`Upload Your Document`,
      uploadDocumentDescription: documentShareDescription,
      loadingUploadInterface: t`Loading upload interface...`,
      processingDocument: t`Processing Document`,
      processingDocumentWait: t`Please wait while we process your document...`,
      documentsUploadedTitle: t`Documents Uploaded!`,
      uploadedDescription: t`Your documents have been successfully uploaded`,
      clearUpload: t`Clear Upload`,
      useSampleFile: t`Use Sample File`,
      uploadFailed: t`Upload failed`,
      failedLoadDocument: t`Could not load your document. Check your connection and try again.`,
      failedLoadSampleFile: t`Failed to load sample file`,
      noFileInUploadResult: t`No file in upload result`,
      missingUploadInfo: t`Missing required upload information`,
      failedDecodeUploadUrl: t`Failed to decode upload URL`,
      failedCreateDocument: t`Failed to create document`,
      failedProcessDocument: t`Could not process your document. Please try again.`,
      errorCreatingDocument: (message: string) =>
        t`Error creating document: ${message}`,
      untitled: t`Untitled`,
      unknownError: t`Unknown error`,
      dataroomCreatedTitle: t`Dataroom created!`,
      dataroomCreatedDescription: (name: string) =>
        t`Your dataroom "${name}" is ready. Let's add documents and invite your team.`,
      createFirstDataroomTitle: t`Create Your First Dataroom`,
      createFirstRoomDescription: t`Give your dataroom a name to get started`,
      dataroomNameLabel: t`Dataroom Name`,
      dataroomNamePlaceholder: t`e.g., Q4 Financial Reports`,
      dataroomNameHint: t`You can change this later in settings`,
      creating: t`Creating`,
      createDataroom: t`Create Dataroom`,
      progressStepLabel: (current: number, total: number) =>
        t`Step ${current} of ${total}`,
    };
  }, [t]);
}

export function useUppyLocale() {
  const { t } = useLingui();
  return uppyLocale(t`Upload Documents`, "files");
}
