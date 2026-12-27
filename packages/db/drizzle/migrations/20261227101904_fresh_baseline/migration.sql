CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE TYPE "AnswerStatus" AS ENUM('DRAFT', 'PUBLISHED');--> statement-breakpoint
CREATE TYPE "BoardItemRequestStatus" AS ENUM('REQUESTED', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'WAIVED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "BoardItemSubmissionStatus" AS ENUM('PENDING_REVIEW', 'APPROVED', 'REJECTED', 'SUPERSEDED');--> statement-breakpoint
CREATE TYPE "BrandKitAppearanceMode" AS ENUM('LIGHT', 'DARK', 'SYSTEM');--> statement-breakpoint
CREATE TYPE "BulkDownloadArchiveStatus" AS ENUM('QUEUED', 'RUNNING', 'CANCELLING', 'CANCELLED', 'COMPLETED', 'FAILED', 'EXPIRED', 'REVOKED');--> statement-breakpoint
CREATE TYPE "contentStatus" AS ENUM('active', 'trashed');--> statement-breakpoint
CREATE TYPE "CustomFieldType" AS ENUM('SHORT_TEXT', 'LONG_TEXT', 'NUMBER', 'PHONE_NUMBER', 'URL', 'CHECKBOX', 'SELECT', 'MULTI_SELECT');--> statement-breakpoint
CREATE TYPE "DataRoomBoardItemActionType" AS ENUM('LINK', 'FILE_DOWNLOAD', 'FILE_UPLOAD');--> statement-breakpoint
CREATE TYPE "DataRoomBoardItemStatus" AS ENUM('OPEN', 'IN_PROGRESS', 'COMPLETE', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "DataroomContentLayout" AS ENUM('TABLE', 'LIST', 'GALLERY');--> statement-breakpoint
CREATE TYPE "DocumentStorageType" AS ENUM('S3_PATH', 'EXTERNAL');--> statement-breakpoint
CREATE TYPE "LinkInvitationDistributionMode" AS ENUM('SINGLE_LINK', 'PER_RECIPIENT_LINK');--> statement-breakpoint
CREATE TYPE "LinkInvitationLinkTypeContext" AS ENUM('DOCUMENT', 'DATAROOM', 'FILE_REQUEST');--> statement-breakpoint
CREATE TYPE "LinkInvitationRecipientStatus" AS ENUM('PENDING', 'SENT', 'CLICKED', 'VIEWED', 'UPLOADED', 'REVOKED', 'EXPIRED');--> statement-breakpoint
CREATE TYPE "LinkInvitationCampaignStatus" AS ENUM('DRAFT', 'SCHEDULED', 'SENDING', 'SENT', 'PARTIAL_FAILURE', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "LinkAudienceType" AS ENUM('GENERAL', 'GROUP', 'TEAM');--> statement-breakpoint
CREATE TYPE "LinkType" AS ENUM('DOCUMENT_LINK', 'DOCUMENT_PERSONAL_LINK', 'DATAROOM_LINK', 'FILE_REQUEST_LINK');--> statement-breakpoint
CREATE TYPE "DataroomNewContentPermissionPolicy" AS ENUM('EXCLUDE', 'AUTO_INCLUDE', 'APPROVE_EACH');--> statement-breakpoint
CREATE TYPE "NodeReviewState" AS ENUM('NEW', 'UPDATED');--> statement-breakpoint
CREATE TYPE "NodeSpaceType" AS ENUM('LIBRARY', 'DATAROOM', 'PERSONAL');--> statement-breakpoint
CREATE TYPE "NodeType" AS ENUM('FOLDER', 'DOCUMENT', 'SECTION');--> statement-breakpoint
CREATE TYPE "NotificationCategory" AS ENUM('VIEWS', 'QA_TASKS', 'AGREEMENTS', 'SHARING', 'UPLOADS', 'BILLING', 'SYSTEM');--> statement-breakpoint
CREATE TYPE "NotificationKind" AS ENUM('VIEW_DOCUMENT', 'VIEW_DATAROOM', 'DOWNLOAD', 'QUESTION_ASKED', 'QUESTION_ANSWERED', 'QUESTION_ASSIGNED', 'QUESTION_STATUS', 'TASK_ASSIGNED', 'TASK_COMMENTED', 'TASK_STATUS', 'TASK_DUE', 'TASK_OVERDUE', 'SUBMISSION_RECEIVED', 'SUBMISSION_APPROVED', 'SUBMISSION_REJECTED', 'AGREEMENT_ACCEPTED', 'MEMBER_JOINED', 'MEMBER_ROLE_CHANGED', 'CAMPAIGN_DONE', 'LINK_EXPIRING', 'FILE_UPLOADED', 'UPLOAD_BATCH_DONE', 'TRIAL_ENDING', 'TRIAL_ENDED', 'SUBSCRIPTION_CHANGED', 'SEAT_LIMIT', 'ONBOARDING_NUDGE', 'BULK_READY', 'BULK_FAILED', 'DOMAIN_INVALID', 'WEBHOOK_DISABLED', 'ROOM_MEMBER_ADDED', 'ROOM_MEMBER_REMOVED', 'LINK_DISABLED', 'LINK_EXPIRED', 'INVITE_BOUNCED', 'SECURITY_ALERT', 'ROOM_ARCHIVED', 'ROOM_UNARCHIVED', 'AUDIT_EVENT', 'WEBHOOK_FAILURE', 'DOCUMENT_STORAGE_LIMIT', 'DOCUMENT_PROCESSING_FAILED', 'DOMAIN_VERIFIED', 'PAYMENT_FAILED');--> statement-breakpoint
CREATE TYPE "PageProcessingStatus" AS ENUM('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED');--> statement-breakpoint
CREATE TYPE "PermissionOwnerType" AS ENUM('GROUP', 'LINK');--> statement-breakpoint
CREATE TYPE "Plan" AS ENUM('personal', 'pro', 'business', 'businessPlus', 'advanced');--> statement-breakpoint
CREATE TYPE "PlanInterval" AS ENUM('month', 'year');--> statement-breakpoint
CREATE TYPE "QuestionPriority" AS ENUM('LOW', 'NORMAL', 'HIGH', 'URGENT');--> statement-breakpoint
CREATE TYPE "QuestionStatus" AS ENUM('OPEN', 'IN_PROGRESS', 'ANSWERED', 'CLOSED');--> statement-breakpoint
CREATE TYPE "StorageImportJobStatus" AS ENUM('QUEUED', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "SubStatus" AS ENUM('incomplete', 'incomplete_expired', 'trialing', 'active', 'past_due', 'canceled', 'unpaid', 'paused');--> statement-breakpoint
CREATE TYPE "ViewOrientation" AS ENUM('HORIZONTAL', 'VERTICAL');--> statement-breakpoint
CREATE TYPE "ViewType" AS ENUM('DOCUMENT_VIEW', 'DOCUMENT_PERSONAL_VIEW', 'DATAROOM_VIEW', 'FILE_REQUEST_VIEW');--> statement-breakpoint
CREATE TYPE "ViewerManagePerm" AS ENUM('replace', 'version', 'delete');--> statement-breakpoint
CREATE TABLE "Account" (
	"id" uuid PRIMARY KEY,
	"accountId" text NOT NULL,
	"providerId" text NOT NULL,
	"userId" uuid NOT NULL,
	"accessToken" text,
	"refreshToken" text,
	"idToken" text,
	"accessTokenExpiresAt" timestamp(3) with time zone,
	"refreshTokenExpiresAt" timestamp(3) with time zone,
	"scope" text,
	"password" text,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Passkey" (
	"id" uuid PRIMARY KEY,
	"name" text,
	"publicKey" text NOT NULL,
	"userId" uuid NOT NULL,
	"credentialID" text NOT NULL,
	"counter" integer NOT NULL,
	"deviceType" text NOT NULL,
	"backedUp" boolean NOT NULL,
	"transports" text,
	"createdAt" timestamp(3) with time zone,
	"lastUsedAt" timestamp(3) with time zone,
	"aaguid" text
);
--> statement-breakpoint
CREATE TABLE "Session" (
	"id" uuid PRIMARY KEY,
	"expiresAt" timestamp(3) with time zone NOT NULL,
	"token" text NOT NULL,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL,
	"ipAddress" text,
	"userAgent" text,
	"userId" uuid NOT NULL,
	"activeOrganizationId" uuid
);
--> statement-breakpoint
CREATE TABLE "User" (
	"id" uuid PRIMARY KEY,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"emailVerified" boolean NOT NULL,
	"image" text,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL,
	"lastActiveOrganizationId" uuid,
	"twoFactorEnabled" boolean,
	"machineOrganizationId" uuid
);
--> statement-breakpoint
CREATE TABLE "Verification" (
	"id" uuid PRIMARY KEY,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expiresAt" timestamp(3) with time zone NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP,
	"updatedAt" timestamp(3) with time zone
);
--> statement-breakpoint
CREATE TABLE "twoFactor" (
	"id" uuid PRIMARY KEY,
	"userId" uuid NOT NULL,
	"secret" text NOT NULL,
	"backupCodes" text NOT NULL,
	"verified" boolean DEFAULT false NOT NULL,
	"failedVerificationCount" integer DEFAULT 0 NOT NULL,
	"lockedUntil" timestamp(3) with time zone
);
--> statement-breakpoint
CREATE TABLE "ApiKey" (
	"id" uuid PRIMARY KEY,
	"organizationId" uuid NOT NULL,
	"name" text NOT NULL,
	"keyPrefix" text NOT NULL,
	"keyHash" text NOT NULL,
	"dataroomIds" uuid[],
	"linkIds" uuid[],
	"owner" text NOT NULL,
	"actorUserId" uuid NOT NULL,
	"createdByUserId" uuid,
	"expiresAt" timestamp(3) with time zone,
	"lastUsedAt" timestamp(3) with time zone,
	"ipAllowlist" text[],
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL,
	CONSTRAINT "ApiKey_dataroomIds_nonempty" CHECK ("dataroomIds" IS NULL OR cardinality("dataroomIds") > 0),
	CONSTRAINT "ApiKey_owner_check" CHECK ("owner" in ('organization', 'personal')),
	CONSTRAINT "ApiKey_linkIds_nonempty" CHECK ("linkIds" IS NULL OR cardinality("linkIds") > 0)
);
--> statement-breakpoint
CREATE TABLE "ApiKeyAudit" (
	"id" uuid PRIMARY KEY,
	"organizationId" uuid NOT NULL,
	"apiKeyId" uuid,
	"actorUserId" uuid,
	"action" text NOT NULL,
	"endpoint" text,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE "BillingCustomer" (
	"id" uuid PRIMARY KEY,
	"organizationId" uuid NOT NULL,
	"stripeCustomerId" text NOT NULL,
	"stripeCustomerEmail" text,
	"hasPaymentMethod" boolean,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "BillingEntitlement" (
	"id" uuid PRIMARY KEY,
	"organizationId" uuid NOT NULL,
	"key" text NOT NULL,
	"stripeCustomerId" text NOT NULL,
	"value" boolean NOT NULL,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "OrgSubscription" (
	"id" uuid PRIMARY KEY,
	"organizationId" uuid NOT NULL,
	"plan" "Plan",
	"status" "SubStatus" DEFAULT 'incomplete'::"SubStatus" NOT NULL,
	"stripeCustomerId" text,
	"stripeSubId" text,
	"planPriceId" text,
	"phases" jsonb DEFAULT '[]' NOT NULL,
	"seats" integer DEFAULT 1 NOT NULL,
	"included" integer DEFAULT 1 NOT NULL,
	"trialEndsAt" timestamp(3) with time zone,
	"trialWithCard" boolean DEFAULT false NOT NULL,
	"lastSubEventAt" timestamp(3) with time zone,
	"periodEnd" timestamp(3) with time zone,
	"cancelAtEnd" boolean DEFAULT false NOT NULL,
	"canceledAt" timestamp(3) with time zone,
	"currency" text DEFAULT 'usd' NOT NULL,
	"interval" "PlanInterval" DEFAULT 'month'::"PlanInterval" NOT NULL,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL,
	"retentionEndsAt" timestamp(3) with time zone,
	"trialReminderBoundary" timestamp(3) with time zone,
	"renewalReminderBoundary" timestamp(3) with time zone,
	"retentionWarningMailAt" timestamp(3) with time zone,
	"syncFailures" integer DEFAULT 0 NOT NULL,
	"accessDeniedAt" timestamp(3) with time zone,
	"suspendedAt" timestamp(3) with time zone,
	"privateS3ItemId" text,
	"privateS3PriceId" text,
	"privateS3CancelAt" timestamp(3) with time zone,
	"privateS3GraceEndsAt" timestamp(3) with time zone,
	"privateS3DisconnectedAt" timestamp(3) with time zone
);
--> statement-breakpoint
CREATE TABLE "StripeEvent" (
	"id" text PRIMARY KEY,
	"type" text NOT NULL,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"claimedAt" timestamp(3) with time zone,
	"handledAt" timestamp(3) with time zone
);
--> statement-breakpoint
CREATE TABLE "BrandKit" (
	"id" uuid PRIMARY KEY,
	"organizationId" uuid NOT NULL,
	"name" text NOT NULL,
	"isDefault" boolean DEFAULT false NOT NULL,
	"logo" text,
	"logoClickUrl" text,
	"banner" text,
	"authTitle" text,
	"dataroomContentLayout" "DataroomContentLayout" DEFAULT 'GALLERY'::"DataroomContentLayout" NOT NULL,
	"appearanceMode" "BrandKitAppearanceMode" DEFAULT 'SYSTEM'::"BrandKitAppearanceMode" NOT NULL,
	"showBanner" boolean DEFAULT true NOT NULL,
	"showFolderTree" boolean DEFAULT true NOT NULL,
	"showLastUpdatedDate" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "BulkDownloadArchive" (
	"id" uuid PRIMARY KEY,
	"organizationId" uuid NOT NULL,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL,
	"status" "BulkDownloadArchiveStatus" NOT NULL,
	"requesterType" text,
	"requestedBy" text,
	"linkId" uuid,
	"viewId" uuid,
	"dataroomId" uuid,
	"scopeType" text,
	"scopeId" uuid,
	"exportTitle" text,
	"zipFileName" text,
	"manifestJson" jsonb,
	"manifestHash" text,
	"dedupeKey" text,
	"watermarkJson" jsonb,
	"failureCode" text,
	"errorMessage" text,
	"cancelRequestedAt" timestamp(3) with time zone,
	"zipKey" text,
	"bucket" text NOT NULL,
	"region" text NOT NULL,
	"provider" text NOT NULL,
	"endpoint" text,
	"credentialId" text,
	"keyPrefix" text,
	"forcePathStyle" boolean,
	"fileCount" integer,
	"artifactExpiresAt" timestamp(3) with time zone,
	"accessExpiresAt" timestamp(3) with time zone,
	"revokedAt" timestamp(3) with time zone,
	"emailTo" text,
	"emailOptIn" boolean DEFAULT true,
	"readyNotifiedAt" timestamp(3) with time zone,
	"failureNotifiedAt" timestamp(3) with time zone,
	"downloadCount" integer DEFAULT 0,
	"lastDownloadedAt" timestamp(3) with time zone,
	"runId" text,
	"processedItems" integer DEFAULT 0,
	"totalItems" integer,
	"progressPct" integer DEFAULT 0,
	CONSTRAINT "BulkDownloadArchive_requesterType_check" CHECK ("requesterType" IS NULL OR "requesterType" in ('USER', 'VIEWER'))
);
--> statement-breakpoint
CREATE TABLE "dataRoom" (
	"id" uuid PRIMARY KEY,
	"name" text NOT NULL,
	"description" text,
	"organizationId" uuid NOT NULL,
	"enableQA" boolean DEFAULT false NOT NULL,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL,
	"rowVersion" integer DEFAULT 1 NOT NULL,
	"isArchived" boolean DEFAULT false NOT NULL,
	"ownerId" uuid NOT NULL,
	"tags" jsonb,
	"roomOnlyUploads" boolean DEFAULT true NOT NULL,
	"purposeType" text,
	"customPurpose" text
);
--> statement-breakpoint
CREATE TABLE "dataRoomExcludedMember" (
	"dataRoomId" uuid,
	"userId" uuid,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	CONSTRAINT "dataRoomExcludedMember_pkey" PRIMARY KEY("dataRoomId","userId")
);
--> statement-breakpoint
CREATE TABLE "dataRoomBoardItem" (
	"id" uuid PRIMARY KEY,
	"dataRoomId" uuid NOT NULL,
	"sectionId" uuid,
	"status" "DataRoomBoardItemStatus" DEFAULT 'OPEN'::"DataRoomBoardItemStatus" NOT NULL,
	"requestStatus" "BoardItemRequestStatus",
	"parentItemId" uuid,
	"title" text NOT NULL,
	"description" text,
	"startAt" timestamp(3) with time zone,
	"dueAt" timestamp(3) with time zone,
	"createdByUserId" uuid,
	"orderIndex" text NOT NULL,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL,
	"completedAt" timestamp(3) with time zone,
	"archivedAt" timestamp(3) with time zone
);
--> statement-breakpoint
CREATE TABLE "dataRoomBoardItemAction" (
	"id" uuid PRIMARY KEY,
	"itemId" uuid NOT NULL,
	"type" "DataRoomBoardItemActionType" NOT NULL,
	"linkName" text,
	"linkUrl" text,
	"documentId" uuid,
	"uploadNodeId" uuid,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dataRoomBoardItemAssignee" (
	"id" uuid PRIMARY KEY,
	"itemId" uuid NOT NULL,
	"userId" uuid NOT NULL,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dataRoomBoardItemComment" (
	"id" uuid PRIMARY KEY,
	"itemId" uuid NOT NULL,
	"body" text NOT NULL,
	"userId" uuid,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dataRoomBoardItemSubmission" (
	"id" uuid PRIMARY KEY,
	"itemId" uuid NOT NULL,
	"dataRoomId" uuid NOT NULL,
	"documentId" uuid NOT NULL,
	"linkId" uuid NOT NULL,
	"viewerId" uuid NOT NULL,
	"status" "BoardItemSubmissionStatus" DEFAULT 'PENDING_REVIEW'::"BoardItemSubmissionStatus" NOT NULL,
	"rejectionReason" text,
	"reviewedByUserId" uuid,
	"reviewedAt" timestamp(3) with time zone,
	"supersededBySubmissionId" uuid,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dataRoomBoardSection" (
	"id" uuid PRIMARY KEY,
	"dataRoomId" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"orderIndex" integer DEFAULT 0 NOT NULL,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dataRoomLinkBoardSection" (
	"id" uuid PRIMARY KEY,
	"linkId" uuid NOT NULL,
	"sectionId" uuid NOT NULL,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dataRoomAnswer" (
	"id" uuid PRIMARY KEY,
	"questionId" uuid NOT NULL,
	"answer" text NOT NULL,
	"userId" uuid,
	"status" "AnswerStatus" DEFAULT 'DRAFT'::"AnswerStatus" NOT NULL,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL,
	"publishedAt" timestamp(3) with time zone
);
--> statement-breakpoint
CREATE TABLE "dataRoomQuestion" (
	"id" uuid PRIMARY KEY,
	"dataRoomId" uuid NOT NULL,
	"question" text NOT NULL,
	"documentId" uuid,
	"nodeId" uuid,
	"viewerId" uuid,
	"userId" uuid,
	"linkId" uuid,
	"status" "QuestionStatus" DEFAULT 'OPEN'::"QuestionStatus" NOT NULL,
	"priority" "QuestionPriority" DEFAULT 'NORMAL'::"QuestionPriority" NOT NULL,
	"isPublished" boolean DEFAULT false NOT NULL,
	"publishedAt" timestamp(3) with time zone,
	"publishedById" uuid,
	"assignedToId" uuid,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL,
	"answeredAt" timestamp(3) with time zone,
	"closedAt" timestamp(3) with time zone
);
--> statement-breakpoint
CREATE TABLE "DocumentVersion" (
	"id" uuid PRIMARY KEY,
	"documentId" uuid NOT NULL,
	"versionNumber" integer DEFAULT 1 NOT NULL,
	"versionName" text,
	"type" text,
	"contentType" text,
	"storageType" "DocumentStorageType" DEFAULT 'S3_PATH'::"DocumentStorageType" NOT NULL,
	"externalUri" text,
	"originalFilePath" text,
	"originalFileName" text,
	"fileSize" bigint DEFAULT 0 NOT NULL,
	"pageCount" integer DEFAULT 1,
	"hasPages" boolean DEFAULT false NOT NULL,
	"length" integer,
	"transcodedFilePath" text,
	"convertedPdfPath" text,
	"bucket" text,
	"region" text,
	"provider" text,
	"endpoint" text,
	"credentialId" text,
	"keyPrefix" text,
	"forcePathStyle" boolean,
	"sheetsName" text[],
	"isPrimary" boolean DEFAULT false NOT NULL,
	"processingStatus" "PageProcessingStatus" DEFAULT 'PENDING'::"PageProcessingStatus" NOT NULL,
	"processingError" text,
	"processingAttempts" integer DEFAULT 0 NOT NULL,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL,
	"createdById" uuid
);
--> statement-breakpoint
CREATE TABLE "DocumentVersionOperation" (
	"id" uuid PRIMARY KEY,
	"organizationId" uuid NOT NULL,
	"documentId" uuid NOT NULL,
	"operationType" text NOT NULL,
	"previousVersionId" uuid,
	"previousVersionNumber" integer,
	"targetVersionId" uuid NOT NULL,
	"targetVersionNumber" integer NOT NULL,
	"actorId" uuid,
	"reason" text,
	"idempotencyKeyHash" text,
	"status" text DEFAULT 'COMPLETED' NOT NULL,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE "document" (
	"id" uuid PRIMARY KEY,
	"name" text NOT NULL,
	"description" text,
	"type" text,
	"contentType" text,
	"storageType" "DocumentStorageType" DEFAULT 'S3_PATH'::"DocumentStorageType" NOT NULL,
	"externalUri" text,
	"originalFilePath" text,
	"originalFileName" text,
	"fileSize" bigint DEFAULT 0 NOT NULL,
	"downloadOnly" boolean DEFAULT false NOT NULL,
	"downloadOnlyIntent" boolean DEFAULT false NOT NULL,
	"viewOrientation" "ViewOrientation" DEFAULT 'HORIZONTAL'::"ViewOrientation" NOT NULL,
	"status" "contentStatus" DEFAULT 'active'::"contentStatus" NOT NULL,
	"pageCount" integer DEFAULT 1,
	"viewCount" integer DEFAULT 0 NOT NULL,
	"linkCount" integer DEFAULT 0 NOT NULL,
	"organizationId" uuid NOT NULL,
	"ownerId" uuid,
	"uploadedByViewerId" uuid,
	"sourceViewId" uuid,
	"sourceLinkId" uuid,
	"isAgreement" boolean DEFAULT false NOT NULL,
	"isArchived" boolean DEFAULT false NOT NULL,
	"metadata" jsonb,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL,
	"rowVersion" integer DEFAULT 1 NOT NULL,
	"deletedAt" timestamp(3) with time zone
);
--> statement-breakpoint
CREATE TABLE "page" (
	"id" uuid PRIMARY KEY,
	"documentVersionId" uuid NOT NULL,
	"pageNumber" integer NOT NULL,
	"originalPath" text,
	"pageLinks" jsonb,
	"metadata" jsonb,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Domain" (
	"id" uuid PRIMARY KEY,
	"slug" text NOT NULL,
	"verified" boolean DEFAULT false NOT NULL,
	"expiredUrl" text,
	"notFoundUrl" text,
	"primary" boolean DEFAULT false NOT NULL,
	"archived" boolean DEFAULT false NOT NULL,
	"lastChecked" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"invalidSince" timestamp(3) with time zone,
	"organizationId" uuid NOT NULL,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "AgreementResponse" (
	"id" uuid PRIMARY KEY,
	"jti" text NOT NULL,
	"documentId" uuid NOT NULL,
	"documentVersionId" uuid NOT NULL,
	"viewId" uuid NOT NULL,
	"acceptedAt" timestamp(3) with time zone NOT NULL,
	"viewerEmail" text NOT NULL,
	"viewerName" text,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "CustomField" (
	"id" uuid PRIMARY KEY,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL,
	"type" "CustomFieldType" NOT NULL,
	"identifier" text NOT NULL,
	"label" text NOT NULL,
	"placeholder" text,
	"required" boolean DEFAULT false NOT NULL,
	"options" text[],
	"disabled" boolean DEFAULT false NOT NULL,
	"linkId" uuid NOT NULL,
	"orderIndex" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "CustomFieldResponse" (
	"id" uuid PRIMARY KEY,
	"data" jsonb NOT NULL,
	"viewId" uuid NOT NULL,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Link" (
	"id" uuid PRIMARY KEY,
	"documentId" uuid,
	"dataRoomId" uuid,
	"linkType" "LinkType" DEFAULT 'DOCUMENT_LINK'::"LinkType" NOT NULL,
	"name" text,
	"description" text,
	"expiresAt" timestamp(3) with time zone,
	"password" text,
	"allowList" text[],
	"denyList" text[],
	"enableAllowList" boolean DEFAULT false,
	"enableDenyList" boolean DEFAULT false,
	"emailProtected" boolean DEFAULT true NOT NULL,
	"emailAuthenticated" boolean DEFAULT false NOT NULL,
	"allowDownload" boolean DEFAULT false,
	"isArchived" boolean DEFAULT false NOT NULL,
	"isActive" boolean DEFAULT true NOT NULL,
	"viewsCount" integer DEFAULT 0 NOT NULL,
	"domainId" uuid,
	"key" text,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL,
	"rowVersion" integer DEFAULT 1 NOT NULL,
	"enableNotification" boolean DEFAULT true NOT NULL,
	"enableScreenshotProtection" boolean DEFAULT false,
	"enableScreenFencing" boolean DEFAULT false,
	"enableSearch" boolean DEFAULT false,
	"enableAgreement" boolean DEFAULT false,
	"agreementDocumentId" uuid,
	"enableWatermark" boolean DEFAULT false,
	"watermarkConfigId" uuid,
	"watermarkConfigJson" jsonb,
	"audienceType" "LinkAudienceType" DEFAULT 'GENERAL'::"LinkAudienceType" NOT NULL,
	"groupId" uuid,
	"metaTitle" text,
	"metaDescription" text,
	"metaImage" text,
	"metaFavicon" text,
	"enableCustomMetaTag" boolean DEFAULT false,
	"enableEmbed" boolean DEFAULT false NOT NULL,
	"enableIndexFile" boolean DEFAULT false,
	"viewerUploadEnabled" boolean DEFAULT false NOT NULL,
	"viewerFolderUploadEnabled" boolean DEFAULT false NOT NULL,
	"viewerManagePermissions" "ViewerManagePerm"[] DEFAULT '{}'::"ViewerManagePerm"[] NOT NULL,
	"dataroomNewContentPermissionPolicy" "DataroomNewContentPermissionPolicy",
	"pauseWhenMuted" boolean DEFAULT false,
	"disablePlaybackSpeedChange" boolean DEFAULT false,
	"disableFastForward" boolean DEFAULT false,
	"organizationId" uuid NOT NULL,
	"fileRequestNodeId" uuid,
	"fileRequestDataRoomNodeId" uuid,
	"parentLinkId" uuid,
	"brandKitId" uuid,
	CONSTRAINT "Link_viewerManagePermissions_check" CHECK ((
        ("linkType" = 'FILE_REQUEST_LINK'::"LinkType"
          OR ("linkType" = 'DATAROOM_LINK'::"LinkType" AND "viewerUploadEnabled" = true)
          OR cardinality("viewerManagePermissions") = 0)
        AND NOT (
          'replace'::"ViewerManagePerm" = ANY("viewerManagePermissions")
          AND 'version'::"ViewerManagePerm" = ANY("viewerManagePermissions")
        )
        AND COALESCE(cardinality(array_positions("viewerManagePermissions", 'replace'::"ViewerManagePerm")), 0) <= 1
        AND COALESCE(cardinality(array_positions("viewerManagePermissions", 'version'::"ViewerManagePerm")), 0) <= 1
        AND COALESCE(cardinality(array_positions("viewerManagePermissions", 'delete'::"ViewerManagePerm")), 0) <= 1
      ))
);
--> statement-breakpoint
CREATE TABLE "LinkPreset" (
	"id" uuid PRIMARY KEY,
	"name" text NOT NULL,
	"organizationId" uuid NOT NULL,
	"enableCustomMetaTag" boolean DEFAULT false,
	"metaTitle" text,
	"metaDescription" text,
	"metaImage" text,
	"metaFavicon" text,
	"enableNotification" boolean DEFAULT false NOT NULL,
	"emailProtected" boolean DEFAULT true,
	"emailAuthenticated" boolean DEFAULT false,
	"allowDownload" boolean DEFAULT false,
	"enableAllowList" boolean DEFAULT false,
	"allowList" text[],
	"enableDenyList" boolean DEFAULT false,
	"denyList" text[],
	"enableScreenshotProtection" boolean DEFAULT false,
	"enableScreenFencing" boolean DEFAULT false,
	"enableSearch" boolean DEFAULT false,
	"expiresAt" timestamp(3) with time zone,
	"enablePassword" boolean DEFAULT false,
	"password" text,
	"enableWatermark" boolean DEFAULT false,
	"watermarkConfigId" uuid,
	"watermarkConfigJson" jsonb,
	"enableAgreement" boolean DEFAULT false,
	"agreementDocumentId" uuid,
	"enableCustomFields" boolean DEFAULT false,
	"customFields" jsonb,
	"pauseWhenMuted" boolean DEFAULT false,
	"disablePlaybackSpeedChange" boolean DEFAULT false,
	"disableFastForward" boolean DEFAULT false,
	"isDefault" boolean DEFAULT false NOT NULL,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL,
	"enableIndexFile" boolean DEFAULT false,
	"viewerUploadEnabled" boolean DEFAULT false,
	"brandKitId" uuid
);
--> statement-breakpoint
CREATE TABLE "watermarkConfig" (
	"id" uuid PRIMARY KEY,
	"name" text NOT NULL,
	"organizationId" uuid NOT NULL,
	"watermarkConfig" jsonb,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "LinkInvitationCampaign" (
	"id" uuid PRIMARY KEY,
	"organizationId" uuid NOT NULL,
	"linkId" uuid NOT NULL,
	"sentByUserId" uuid,
	"templateId" uuid,
	"subject" text NOT NULL,
	"customMessage" text,
	"distributionMode" "LinkInvitationDistributionMode" DEFAULT 'SINGLE_LINK'::"LinkInvitationDistributionMode" NOT NULL,
	"linkTypeContext" "LinkInvitationLinkTypeContext" NOT NULL,
	"status" "LinkInvitationCampaignStatus" DEFAULT 'DRAFT'::"LinkInvitationCampaignStatus" NOT NULL,
	"scheduledAt" timestamp(3) with time zone,
	"triggerRunId" text,
	"sentAt" timestamp(3) with time zone,
	"sendCopyToSender" boolean DEFAULT false NOT NULL,
	"recipientCount" integer DEFAULT 0 NOT NULL,
	"metadata" jsonb,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "LinkInvitationRecipient" (
	"id" uuid PRIMARY KEY,
	"campaignId" uuid NOT NULL,
	"recipientEmail" text NOT NULL,
	"viewerId" uuid,
	"childLinkId" uuid,
	"inviteTokenHash" text NOT NULL,
	"status" "LinkInvitationRecipientStatus" DEFAULT 'PENDING'::"LinkInvitationRecipientStatus" NOT NULL,
	"sentAt" timestamp(3) with time zone,
	"firstClickedAt" timestamp(3) with time zone,
	"firstViewedAt" timestamp(3) with time zone,
	"revokedAt" timestamp(3) with time zone,
	"bouncedAt" timestamp(3) with time zone,
	"complainedAt" timestamp(3) with time zone,
	"resendCount" integer DEFAULT 0 NOT NULL,
	"resendId" text,
	"lastResentAt" timestamp(3) with time zone,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "LinkInvitationTemplate" (
	"id" uuid PRIMARY KEY,
	"organizationId" uuid NOT NULL,
	"name" text NOT NULL,
	"subject" text NOT NULL,
	"body" text NOT NULL,
	"linkTypeContext" "LinkInvitationLinkTypeContext",
	"isDefault" boolean DEFAULT false NOT NULL,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "OrganizationInvitationSettings" (
	"id" uuid PRIMARY KEY,
	"organizationId" uuid NOT NULL,
	"defaultDistributionMode" "LinkInvitationDistributionMode" DEFAULT 'SINGLE_LINK'::"LinkInvitationDistributionMode" NOT NULL,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "node" (
	"id" uuid PRIMARY KEY,
	"organizationId" uuid NOT NULL,
	"spaceType" "NodeSpaceType" NOT NULL,
	"dataRoomId" uuid,
	"nodeType" "NodeType" NOT NULL,
	"documentId" uuid,
	"parentId" uuid,
	"name" text NOT NULL,
	"nameKey" text NOT NULL,
	"nameOverridden" boolean DEFAULT false NOT NULL,
	"position" text NOT NULL,
	"indexNumber" integer,
	"status" "contentStatus" DEFAULT 'active'::"contentStatus" NOT NULL,
	"deletedAt" timestamp(3) with time zone,
	"originalParentId" uuid,
	"documentVersionId" uuid,
	"uploadedByViewerId" uuid,
	"pendingReview" "NodeReviewState",
	"ownerId" uuid,
	"createdBy" uuid,
	"updatedBy" uuid,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL,
	"rowVersion" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "node_type_document_id" CHECK (
      (("nodeType" = 'FOLDER' OR "nodeType" = 'SECTION') AND "documentId" IS NULL)
      OR ("nodeType" = 'DOCUMENT' AND "documentId" IS NOT NULL)
    ),
	CONSTRAINT "node_space_scope_consistency" CHECK (
      ("spaceType" = 'DATAROOM' AND "dataRoomId" IS NOT NULL)
      OR ("spaceType" = 'LIBRARY' AND "dataRoomId" IS NULL)
      OR ("spaceType" = 'PERSONAL' AND "dataRoomId" IS NULL AND "ownerId" IS NOT NULL)
    ),
	CONSTRAINT "node_no_self_parent" CHECK ("parentId" IS DISTINCT FROM "id")
);
--> statement-breakpoint
CREATE TABLE "nodePermission" (
	"id" uuid PRIMARY KEY,
	"ownerType" "PermissionOwnerType" NOT NULL,
	"linkId" uuid,
	"groupId" uuid,
	"nodeId" uuid NOT NULL,
	"canView" boolean DEFAULT true NOT NULL,
	"canDownload" boolean DEFAULT false NOT NULL,
	"pendingReview" boolean DEFAULT false NOT NULL,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL,
	CONSTRAINT "nodePermission_owner_type_consistency" CHECK (
      ("ownerType" = 'LINK' AND "linkId" IS NOT NULL AND "groupId" IS NULL)
      OR ("ownerType" = 'GROUP' AND "groupId" IS NOT NULL AND "linkId" IS NULL)
    )
);
--> statement-breakpoint
CREATE TABLE "nodeTag" (
	"nodeId" uuid,
	"tagId" uuid,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	CONSTRAINT "nodeTag_pkey" PRIMARY KEY("nodeId","tagId")
);
--> statement-breakpoint
CREATE TABLE "Notification" (
	"id" uuid PRIMARY KEY,
	"organizationId" uuid NOT NULL,
	"userId" uuid NOT NULL,
	"dataRoomId" uuid,
	"kind" "NotificationKind" NOT NULL,
	"category" "NotificationCategory" NOT NULL,
	"body" text,
	"deepLink" text,
	"subscriptionKey" text,
	"dedupeKey" text,
	"count" integer DEFAULT 1 NOT NULL,
	"readAt" timestamp(3) with time zone,
	"seenAt" timestamp(3) with time zone,
	"expiresAt" timestamp(3) with time zone,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE "NotificationPreference" (
	"id" uuid PRIMARY KEY,
	"organizationId" uuid NOT NULL,
	"userId" uuid NOT NULL,
	"kind" "NotificationKind" NOT NULL,
	"inApp" boolean DEFAULT true NOT NULL,
	"email" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Invitation" (
	"id" uuid PRIMARY KEY,
	"organizationId" uuid NOT NULL,
	"email" text NOT NULL,
	"role" text DEFAULT 'member' NOT NULL,
	"status" text NOT NULL,
	"resendId" text,
	"tokenHash" text,
	"expiresAt" timestamp(3) with time zone NOT NULL,
	"inviterId" uuid NOT NULL,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	CONSTRAINT "Invitation_role_check" CHECK ("role" in ('member', 'admin')),
	CONSTRAINT "Invitation_status_check" CHECK ("status" in ('pending', 'accepted', 'declined', 'cancelled', 'expired'))
);
--> statement-breakpoint
CREATE TABLE "Member" (
	"id" uuid PRIMARY KEY,
	"organizationId" uuid NOT NULL,
	"userId" uuid NOT NULL,
	"role" text NOT NULL,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	CONSTRAINT "Member_role_check" CHECK ("role" in ('owner', 'admin', 'member'))
);
--> statement-breakpoint
CREATE TABLE "OrgStorageCredential" (
	"id" uuid PRIMARY KEY,
	"organizationId" uuid NOT NULL,
	"accessKeyIdEncrypted" text NOT NULL,
	"secretAccessKeyEncrypted" text NOT NULL,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Organization" (
	"id" uuid PRIMARY KEY,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"logo" text,
	"description" text,
	"brandUrl" text,
	"socialLinks" jsonb,
	"timezone" text,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"metadata" text
);
--> statement-breakpoint
CREATE TABLE "StorageImportJob" (
	"id" uuid PRIMARY KEY,
	"organizationId" uuid NOT NULL,
	"createdById" uuid,
	"status" "StorageImportJobStatus" DEFAULT 'QUEUED'::"StorageImportJobStatus" NOT NULL,
	"triggerRunId" text,
	"errorMessage" text,
	"cancelled" boolean DEFAULT false NOT NULL,
	"selection" jsonb NOT NULL,
	"destination" jsonb NOT NULL,
	"stats" jsonb,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL,
	"completedAt" timestamp(3) with time zone
);
--> statement-breakpoint
CREATE TABLE "StorageImportedObject" (
	"id" uuid PRIMARY KEY,
	"organizationId" uuid NOT NULL,
	"bucket" text NOT NULL,
	"endpoint" text DEFAULT '' NOT NULL,
	"sourceKey" text NOT NULL,
	"etag" text,
	"documentId" uuid NOT NULL,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE "LinkPresetTag" (
	"id" uuid PRIMARY KEY,
	"linkPresetId" uuid NOT NULL,
	"tagId" uuid NOT NULL,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE "LinkTag" (
	"id" uuid PRIMARY KEY,
	"linkId" uuid NOT NULL,
	"tagId" uuid NOT NULL,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Tag" (
	"id" uuid PRIMARY KEY,
	"name" text NOT NULL,
	"color" text,
	"organizationId" uuid NOT NULL,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Upload" (
	"id" uuid PRIMARY KEY,
	"organizationId" uuid NOT NULL,
	"key" text NOT NULL,
	"fileName" text NOT NULL,
	"contentType" text NOT NULL,
	"size" bigint NOT NULL,
	"multipartId" text,
	"bucket" text NOT NULL,
	"region" text NOT NULL,
	"provider" text NOT NULL,
	"endpoint" text,
	"credentialId" text,
	"keyPrefix" text,
	"forcePathStyle" boolean,
	"createdById" uuid,
	"expiresAt" timestamp(3) with time zone NOT NULL,
	"claimId" text,
	"claimedAt" timestamp(3) with time zone,
	"consumedAt" timestamp(3) with time zone,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE "UserPreferences" (
	"id" uuid PRIMARY KEY,
	"userId" uuid NOT NULL,
	"timezone" text,
	"language" text,
	"dateFormat" text,
	"timeFormat" text,
	"dataroomNewContentPermissionPolicy" "DataroomNewContentPermissionPolicy" DEFAULT 'AUTO_INCLUDE'::"DataroomNewContentPermissionPolicy" NOT NULL,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "View" (
	"id" uuid PRIMARY KEY,
	"linkId" uuid,
	"documentId" uuid,
	"dataRoomId" uuid,
	"dataRoomViewId" uuid,
	"viewerEmail" text,
	"viewerName" text,
	"verified" boolean DEFAULT false NOT NULL,
	"viewedAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"downloadedAt" timestamp(3) with time zone,
	"isDownloadOnly" boolean DEFAULT false NOT NULL,
	"viewType" "ViewType" DEFAULT 'DOCUMENT_VIEW'::"ViewType" NOT NULL,
	"viewerId" uuid,
	"groupId" uuid,
	"isArchived" boolean DEFAULT false NOT NULL,
	"organizationId" uuid NOT NULL,
	"verificationSyncedAt" timestamp(3) with time zone
);
--> statement-breakpoint
CREATE TABLE "Viewer" (
	"id" uuid PRIMARY KEY,
	"email" text NOT NULL,
	"verified" boolean DEFAULT false NOT NULL,
	"invitedAt" timestamp(3) with time zone,
	"isInternal" boolean DEFAULT false NOT NULL,
	"isArchived" boolean DEFAULT false NOT NULL,
	"tags" jsonb,
	"organizationId" uuid NOT NULL,
	"viewsCount" integer DEFAULT 0 NOT NULL,
	"uploadsCount" integer DEFAULT 0 NOT NULL,
	"lastViewedAt" timestamp(3) with time zone,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ViewerGroup" (
	"id" uuid PRIMARY KEY,
	"name" text NOT NULL,
	"description" text,
	"dataRoomId" uuid,
	"organizationId" uuid NOT NULL,
	"allowForEveryone" boolean DEFAULT false NOT NULL,
	"enableAllowList" boolean DEFAULT false NOT NULL,
	"allowList" text[],
	"tags" jsonb,
	"archivedAt" timestamp(3) with time zone,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL,
	"rowVersion" integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ViewerGroupMembership" (
	"id" uuid PRIMARY KEY,
	"groupId" uuid NOT NULL,
	"viewerId" uuid NOT NULL,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "WebhookDelivery" (
	"id" uuid PRIMARY KEY,
	"organizationId" uuid NOT NULL,
	"webhookId" uuid NOT NULL,
	"eventId" uuid NOT NULL,
	"eventName" text NOT NULL,
	"deliveryId" text NOT NULL UNIQUE,
	"targetUrl" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"apiVersion" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	"lastHttpStatus" integer,
	"lastError" text,
	"requestBodyPreview" text,
	"requestBodySha256" text,
	"responsePreview" text,
	"responseBodySha256" text,
	"lastAttemptAt" timestamp(3) with time zone,
	"clearedAt" timestamp(3) with time zone,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL,
	CONSTRAINT "WebhookDelivery_status_check" CHECK ("status" in ('pending', 'running', 'retrying', 'paused', 'succeeded', 'failed'))
);
--> statement-breakpoint
CREATE TABLE "WebhookDeliveryAttempt" (
	"id" uuid PRIMARY KEY,
	"organizationId" uuid NOT NULL,
	"deliveryId" uuid NOT NULL,
	"attemptNo" integer NOT NULL,
	"startedAt" timestamp(3) with time zone NOT NULL,
	"finishedAt" timestamp(3) with time zone,
	"httpStatus" integer,
	"latencyMs" integer,
	"error" text,
	"requestBodyPreview" text,
	"requestBodySha256" text,
	"responsePreview" text,
	"responseBodySha256" text,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE "WebhookEndpoint" (
	"id" uuid PRIMARY KEY,
	"organizationId" uuid NOT NULL,
	"targetUrl" text NOT NULL,
	"description" text,
	"operations" text[] DEFAULT '{}'::text[],
	"secret" text,
	"secretRotatedAt" timestamp(3) with time zone,
	"previousSecret" text,
	"consecutiveFailures" integer DEFAULT 0 NOT NULL,
	"failingSince" timestamp(3) with time zone,
	"disabledAt" timestamp(3) with time zone,
	"disabledReason" text,
	"apiVersion" text DEFAULT '2026-11-01' NOT NULL,
	"customHeaders" jsonb,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL,
	"rowVersion" integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "WebhookOutbox" (
	"id" uuid PRIMARY KEY,
	"organizationId" uuid NOT NULL,
	"eventId" uuid NOT NULL UNIQUE,
	"eventName" text NOT NULL,
	"objectName" text NOT NULL,
	"action" text NOT NULL,
	"record" jsonb NOT NULL,
	"matchedWebhookIds" uuid[],
	"userId" uuid,
	"updatedFields" text[],
	"workspaceSlug" text,
	"workspaceName" text,
	"occurredAt" timestamp(3) with time zone NOT NULL,
	"relayedAt" timestamp(3) with time zone,
	"claimedBy" text,
	"claimedUntil" timestamp(3) with time zone,
	"attempts" integer DEFAULT 0 NOT NULL,
	"deadLetteredAt" timestamp(3) with time zone,
	"createdAt" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE INDEX "Account_accountId_idx" ON "Account" ("accountId");--> statement-breakpoint
CREATE INDEX "Account_providerId_accountId_idx" ON "Account" ("providerId","accountId");--> statement-breakpoint
CREATE INDEX "Account_userId_providerId_idx" ON "Account" ("userId","providerId");--> statement-breakpoint
CREATE UNIQUE INDEX "Passkey_credentialID_key" ON "Passkey" ("credentialID");--> statement-breakpoint
CREATE INDEX "Passkey_userId_idx" ON "Passkey" ("userId");--> statement-breakpoint
CREATE INDEX "Session_activeOrganizationId_idx" ON "Session" ("activeOrganizationId");--> statement-breakpoint
CREATE INDEX "Session_expiresAt_idx" ON "Session" ("expiresAt");--> statement-breakpoint
CREATE UNIQUE INDEX "Session_token_key" ON "Session" ("token");--> statement-breakpoint
CREATE INDEX "Session_userId_expiresAt_idx" ON "Session" ("userId","expiresAt");--> statement-breakpoint
CREATE UNIQUE INDEX "User_email_key" ON "User" ("email");--> statement-breakpoint
CREATE INDEX "User_machineOrganizationId_idx" ON "User" ("machineOrganizationId") WHERE "machineOrganizationId" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "User_lastActiveOrganizationId_idx" ON "User" ("lastActiveOrganizationId");--> statement-breakpoint
CREATE INDEX "User_name_trgm_idx" ON "User" USING gin ("name" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "User_email_trgm_idx" ON "User" USING gin ("email" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "Verification_expiresAt_idx" ON "Verification" ("expiresAt");--> statement-breakpoint
CREATE INDEX "Verification_identifier_value_idx" ON "Verification" ("identifier","value");--> statement-breakpoint
CREATE UNIQUE INDEX "Verification_app_identifier_key" ON "Verification" ("identifier") WHERE "identifier" LIKE 'otp:%'
  OR "identifier" LIKE 'link-verification:%'
  OR "identifier" LIKE 'link-preview:%'
  OR "identifier" LIKE '2fa-enroll:%'
  OR "identifier" LIKE '2fa-recovery:%'
  OR "identifier" LIKE 'pending-passkey-login:%'
  OR "identifier" LIKE 'totp-replay:%'
  OR "identifier" LIKE 'view-asset-bootstrap:%';--> statement-breakpoint
CREATE UNIQUE INDEX "twoFactor_userId_key" ON "twoFactor" ("userId");--> statement-breakpoint
CREATE UNIQUE INDEX "ApiKey_keyHash_key" ON "ApiKey" ("keyHash");--> statement-breakpoint
CREATE INDEX "ApiKey_org_created_id_idx" ON "ApiKey" ("organizationId","createdAt" DESC,"id" DESC);--> statement-breakpoint
CREATE INDEX "ApiKey_createdByUserId_idx" ON "ApiKey" ("createdByUserId");--> statement-breakpoint
CREATE INDEX "ApiKey_actorUserId_idx" ON "ApiKey" ("actorUserId");--> statement-breakpoint
CREATE INDEX "ApiKeyAudit_org_created_id_idx" ON "ApiKeyAudit" ("organizationId","createdAt" DESC,"id");--> statement-breakpoint
CREATE INDEX "ApiKeyAudit_key_created_idx" ON "ApiKeyAudit" ("apiKeyId","createdAt" DESC);--> statement-breakpoint
CREATE INDEX "ApiKeyAudit_actorUserId_idx" ON "ApiKeyAudit" ("actorUserId");--> statement-breakpoint
CREATE UNIQUE INDEX "BillingCustomer_organizationId_key" ON "BillingCustomer" ("organizationId");--> statement-breakpoint
CREATE UNIQUE INDEX "BillingCustomer_stripeCustomerId_key" ON "BillingCustomer" ("stripeCustomerId");--> statement-breakpoint
CREATE UNIQUE INDEX "BillingEntitlement_organizationId_key_key" ON "BillingEntitlement" ("organizationId","key");--> statement-breakpoint
CREATE INDEX "BillingEntitlement_stripeCustomerId_idx" ON "BillingEntitlement" ("stripeCustomerId");--> statement-breakpoint
CREATE UNIQUE INDEX "OrgSubscription_organizationId_key" ON "OrgSubscription" ("organizationId");--> statement-breakpoint
CREATE INDEX "OrgSubscription_retentionEndsAt_idx" ON "OrgSubscription" ("retentionEndsAt");--> statement-breakpoint
CREATE INDEX "OrgSubscription_retentionWarningMailAt_idx" ON "OrgSubscription" ("retentionWarningMailAt");--> statement-breakpoint
CREATE INDEX "OrgSubscription_status_idx" ON "OrgSubscription" ("status");--> statement-breakpoint
CREATE INDEX "OrgSubscription_canceledAt_idx" ON "OrgSubscription" ("canceledAt");--> statement-breakpoint
CREATE UNIQUE INDEX "OrgSubscription_stripeCustomerId_key" ON "OrgSubscription" ("stripeCustomerId");--> statement-breakpoint
CREATE UNIQUE INDEX "OrgSubscription_stripeSubId_key" ON "OrgSubscription" ("stripeSubId");--> statement-breakpoint
CREATE INDEX "OrgSubscription_trialEndsAt_idx" ON "OrgSubscription" ("trialEndsAt");--> statement-breakpoint
CREATE INDEX "StripeEvent_handledAt_idx" ON "StripeEvent" ("handledAt");--> statement-breakpoint
CREATE UNIQUE INDEX "BrandKit_organizationId_isDefault_key" ON "BrandKit" ("organizationId") WHERE "isDefault" = true;--> statement-breakpoint
CREATE INDEX "BrandKit_organizationId_idx" ON "BrandKit" ("organizationId");--> statement-breakpoint
CREATE INDEX "BrandKit_name_trgm_idx" ON "BrandKit" USING gin ("name" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "BulkDownloadArchive_organizationId_createdAt_idx" ON "BulkDownloadArchive" ("organizationId","createdAt");--> statement-breakpoint
CREATE INDEX "BulkDownloadArchive_status_createdAt_idx" ON "BulkDownloadArchive" ("status","createdAt");--> statement-breakpoint
CREATE INDEX "BulkDownloadArchive_status_effectiveExpiry_idx" ON "BulkDownloadArchive" ("status",coalesce(
    "artifactExpiresAt",
    "accessExpiresAt",
    (("createdAt" AT TIME ZONE 'UTC') + make_interval(secs => 259200)) AT TIME ZONE 'UTC'
  ),"id");--> statement-breakpoint
CREATE INDEX "BulkDownloadArchive_dedupeKey_idx" ON "BulkDownloadArchive" ("organizationId","dedupeKey");--> statement-breakpoint
CREATE UNIQUE INDEX "BulkDownloadArchive_live_dedupeKey_idx" ON "BulkDownloadArchive" ("organizationId","dedupeKey") WHERE "dedupeKey" is not null and "status" in ('QUEUED', 'RUNNING', 'CANCELLING', 'COMPLETED');--> statement-breakpoint
CREATE INDEX "BulkDownloadArchive_dataroomId_createdAt_idx" ON "BulkDownloadArchive" ("dataroomId","createdAt");--> statement-breakpoint
CREATE INDEX "dataRoom_createdAt_idx" ON "dataRoom" ("createdAt");--> statement-breakpoint
CREATE INDEX "dataRoom_organizationId_isArchived_updatedAt_idx" ON "dataRoom" ("organizationId","isArchived","updatedAt" DESC);--> statement-breakpoint
CREATE INDEX "dataRoom_organizationId_isArchived_createdAt_id_idx" ON "dataRoom" ("organizationId","isArchived","createdAt" DESC,"id" DESC);--> statement-breakpoint
CREATE INDEX "dataRoom_ownerId_idx" ON "dataRoom" ("ownerId");--> statement-breakpoint
CREATE INDEX "dataRoom_tags_gin_idx" ON "dataRoom" USING gin ("tags");--> statement-breakpoint
CREATE INDEX "dataRoomExcludedMember_userId_idx" ON "dataRoomExcludedMember" ("userId");--> statement-breakpoint
CREATE INDEX "dataRoomBoardItem_dataRoomId_sectionId_orderIndex_idx" ON "dataRoomBoardItem" ("dataRoomId","sectionId","orderIndex");--> statement-breakpoint
CREATE INDEX "dataRoomBoardItem_dataRoomId_status_orderIndex_idx" ON "dataRoomBoardItem" ("dataRoomId","status","orderIndex");--> statement-breakpoint
CREATE INDEX "dataRoomBoardItem_dataRoomId_requestStatus_idx" ON "dataRoomBoardItem" ("dataRoomId","requestStatus");--> statement-breakpoint
CREATE INDEX "dataRoomBoardItem_createdByUserId_idx" ON "dataRoomBoardItem" ("createdByUserId");--> statement-breakpoint
CREATE INDEX "dataRoomBoardItem_dueAt_idx" ON "dataRoomBoardItem" ("dueAt");--> statement-breakpoint
CREATE INDEX "dataRoomBoardItem_dataRoomId_title_id_idx" ON "dataRoomBoardItem" ("dataRoomId","title","id");--> statement-breakpoint
CREATE INDEX "dataRoomBoardItem_dataRoomId_startAt_id_idx" ON "dataRoomBoardItem" ("dataRoomId","startAt","id");--> statement-breakpoint
CREATE INDEX "dataRoomBoardItem_dataRoomId_dueAt_id_idx" ON "dataRoomBoardItem" ("dataRoomId","dueAt","id");--> statement-breakpoint
CREATE INDEX "dataRoomBoardItem_overdue_idx" ON "dataRoomBoardItem" ("dataRoomId","dueAt","status");--> statement-breakpoint
CREATE INDEX "dataRoomBoardItem_parentItemId_idx" ON "dataRoomBoardItem" ("parentItemId");--> statement-breakpoint
CREATE INDEX "dataRoomBoardItem_title_trgm_idx" ON "dataRoomBoardItem" USING gin ("title" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "dataRoomBoardItemAction_documentId_idx" ON "dataRoomBoardItemAction" ("documentId");--> statement-breakpoint
CREATE UNIQUE INDEX "dataRoomBoardItemAction_itemId_key" ON "dataRoomBoardItemAction" ("itemId");--> statement-breakpoint
CREATE INDEX "dataRoomBoardItemAction_type_idx" ON "dataRoomBoardItemAction" ("type");--> statement-breakpoint
CREATE INDEX "dataRoomBoardItemAction_uploadNodeId_idx" ON "dataRoomBoardItemAction" ("uploadNodeId");--> statement-breakpoint
CREATE UNIQUE INDEX "dataRoomBoardItemAssignee_itemId_userId_key" ON "dataRoomBoardItemAssignee" ("itemId","userId");--> statement-breakpoint
CREATE INDEX "dataRoomBoardItemAssignee_userId_idx" ON "dataRoomBoardItemAssignee" ("userId");--> statement-breakpoint
CREATE INDEX "dataRoomBoardItemComment_itemId_createdAt_idx" ON "dataRoomBoardItemComment" ("itemId","createdAt" DESC);--> statement-breakpoint
CREATE INDEX "dataRoomBoardItemComment_userId_idx" ON "dataRoomBoardItemComment" ("userId");--> statement-breakpoint
CREATE UNIQUE INDEX "dataRoomBoardItemSubmission_documentId_key" ON "dataRoomBoardItemSubmission" ("documentId");--> statement-breakpoint
CREATE INDEX "dataRoomBoardItemSubmission_itemId_status_idx" ON "dataRoomBoardItemSubmission" ("itemId","status");--> statement-breakpoint
CREATE INDEX "dataRoomBoardItemSubmission_dataRoomId_status_idx" ON "dataRoomBoardItemSubmission" ("dataRoomId","status");--> statement-breakpoint
CREATE INDEX "dataRoomBoardItemSubmission_linkId_idx" ON "dataRoomBoardItemSubmission" ("linkId");--> statement-breakpoint
CREATE INDEX "dataRoomBoardItemSubmission_reviewedByUserId_idx" ON "dataRoomBoardItemSubmission" ("reviewedByUserId") WHERE "reviewedByUserId" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "dataRoomBoardItemSubmission_supersededBySubmissionId_idx" ON "dataRoomBoardItemSubmission" ("supersededBySubmissionId") WHERE "supersededBySubmissionId" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "dataRoomBoardItemSubmission_viewerId_idx" ON "dataRoomBoardItemSubmission" ("viewerId");--> statement-breakpoint
CREATE INDEX "dataRoomBoardSection_dataRoomId_orderIndex_idx" ON "dataRoomBoardSection" ("dataRoomId","orderIndex");--> statement-breakpoint
CREATE UNIQUE INDEX "dataRoomLinkBoardSection_linkId_sectionId_key" ON "dataRoomLinkBoardSection" ("linkId","sectionId");--> statement-breakpoint
CREATE INDEX "dataRoomLinkBoardSection_sectionId_idx" ON "dataRoomLinkBoardSection" ("sectionId");--> statement-breakpoint
CREATE INDEX "dataRoomAnswer_questionId_status_createdAt_idx" ON "dataRoomAnswer" ("questionId","status","createdAt");--> statement-breakpoint
CREATE INDEX "dataRoomAnswer_userId_idx" ON "dataRoomAnswer" ("userId");--> statement-breakpoint
CREATE INDEX "dataRoomQuestion_assignedToId_idx" ON "dataRoomQuestion" ("assignedToId");--> statement-breakpoint
CREATE INDEX "dataRoomQuestion_dataRoomId_isPublished_createdAt_id_idx" ON "dataRoomQuestion" ("dataRoomId","isPublished","createdAt" DESC,"id" DESC);--> statement-breakpoint
CREATE INDEX "dataRoomQuestion_dataRoomId_priority_id_idx" ON "dataRoomQuestion" ("dataRoomId","priority","id" DESC);--> statement-breakpoint
CREATE INDEX "dataRoomQuestion_dataRoomId_question_id_idx" ON "dataRoomQuestion" ("dataRoomId","question","id" DESC);--> statement-breakpoint
CREATE INDEX "dataRoomQuestion_dataRoomId_status_createdAt_idx" ON "dataRoomQuestion" ("dataRoomId","status","createdAt" DESC);--> statement-breakpoint
CREATE INDEX "dataRoomQuestion_documentId_idx" ON "dataRoomQuestion" ("documentId");--> statement-breakpoint
CREATE INDEX "dataRoomQuestion_nodeId_idx" ON "dataRoomQuestion" ("nodeId");--> statement-breakpoint
CREATE INDEX "dataRoomQuestion_linkId_idx" ON "dataRoomQuestion" ("linkId");--> statement-breakpoint
CREATE INDEX "dataRoomQuestion_userId_idx" ON "dataRoomQuestion" ("userId");--> statement-breakpoint
CREATE INDEX "dataRoomQuestion_viewerId_idx" ON "dataRoomQuestion" ("viewerId");--> statement-breakpoint
CREATE INDEX "dataRoomQuestion_publishedById_idx" ON "dataRoomQuestion" ("publishedById");--> statement-breakpoint
CREATE INDEX "DocumentVersion_createdById_idx" ON "DocumentVersion" ("createdById");--> statement-breakpoint
CREATE UNIQUE INDEX "DocumentVersion_documentId_versionNumber_key" ON "DocumentVersion" ("documentId","versionNumber");--> statement-breakpoint
CREATE UNIQUE INDEX "DocumentVersion_documentId_primary_key" ON "DocumentVersion" ("documentId") WHERE "isPrimary";--> statement-breakpoint
CREATE INDEX "DocumentVersion_documentId_isPrimary_versionNumber_idx" ON "DocumentVersion" ("documentId","isPrimary","versionNumber" DESC);--> statement-breakpoint
CREATE INDEX "DocumentVersion_documentId_versionNumber_id_idx" ON "DocumentVersion" ("documentId","versionNumber" DESC,"id" DESC);--> statement-breakpoint
CREATE INDEX "DocumentVersion_originalFilePath_idx" ON "DocumentVersion" ("originalFilePath");--> statement-breakpoint
CREATE INDEX "DocumentVersion_documentId_originalFilePath_idx" ON "DocumentVersion" ("documentId","originalFilePath");--> statement-breakpoint
CREATE INDEX "DocumentVersion_transcodedFilePath_idx" ON "DocumentVersion" ("transcodedFilePath");--> statement-breakpoint
CREATE INDEX "DocumentVersion_convertedPdfPath_idx" ON "DocumentVersion" ("convertedPdfPath");--> statement-breakpoint
CREATE INDEX "DocumentVersion_processingStatus_hasPages_idx" ON "DocumentVersion" ("processingStatus","hasPages");--> statement-breakpoint
CREATE INDEX "DocumentVersion_processingStatus_updatedAt_id_idx" ON "DocumentVersion" ("processingStatus","updatedAt","id");--> statement-breakpoint
CREATE UNIQUE INDEX "DocumentVersionOperation_org_idempotency_key" ON "DocumentVersionOperation" ("organizationId","idempotencyKeyHash") WHERE "idempotencyKeyHash" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "DocumentVersionOperation_document_createdAt_idx" ON "DocumentVersionOperation" ("documentId","createdAt" DESC);--> statement-breakpoint
CREATE INDEX "document_deletedAt_idx" ON "document" ("deletedAt");--> statement-breakpoint
CREATE INDEX "document_organizationId_originalFilePath_idx" ON "document" ("organizationId","originalFilePath");--> statement-breakpoint
CREATE INDEX "document_organizationId_isAgreement_isArchived_idx" ON "document" ("organizationId","isAgreement","isArchived");--> statement-breakpoint
CREATE INDEX "document_organizationId_ownerId_idx" ON "document" ("organizationId","ownerId");--> statement-breakpoint
CREATE INDEX "document_organizationId_status_createdAt_id_idx" ON "document" ("organizationId","status","createdAt" DESC,"id" DESC);--> statement-breakpoint
CREATE INDEX "document_ownerId_status_idx" ON "document" ("ownerId","status");--> statement-breakpoint
CREATE INDEX "document_sourceViewId_idx" ON "document" ("sourceViewId") WHERE "sourceViewId" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "document_sourceLinkId_idx" ON "document" ("sourceLinkId");--> statement-breakpoint
CREATE INDEX "document_sourceLink_upload_status_updatedAt_idx" ON "document" ("organizationId","sourceLinkId","uploadedByViewerId","status","updatedAt" DESC);--> statement-breakpoint
CREATE INDEX "document_name_trgm_idx" ON "document" USING gin ("name" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "document_uploadedByViewerId_idx" ON "document" ("uploadedByViewerId");--> statement-breakpoint
CREATE INDEX "page_originalPath_idx" ON "page" ("originalPath");--> statement-breakpoint
CREATE UNIQUE INDEX "page_documentVersionId_pageNumber_key" ON "page" ("documentVersionId","pageNumber");--> statement-breakpoint
CREATE INDEX "Domain_lastChecked_idx" ON "Domain" ("lastChecked");--> statement-breakpoint
CREATE INDEX "Domain_organizationId_archived_primary_idx" ON "Domain" ("organizationId","archived","primary");--> statement-breakpoint
CREATE UNIQUE INDEX "Domain_organizationId_slug_key" ON "Domain" ("organizationId","slug");--> statement-breakpoint
CREATE UNIQUE INDEX "Domain_slug_verified_key" ON "Domain" ("slug") WHERE "verified" = true and "archived" = false;--> statement-breakpoint
CREATE UNIQUE INDEX "Domain_organizationId_primary_key" ON "Domain" ("organizationId") WHERE "primary" = true;--> statement-breakpoint
CREATE INDEX "Domain_organizationId_verified_lastChecked_idx" ON "Domain" ("organizationId","verified","lastChecked");--> statement-breakpoint
CREATE INDEX "AgreementResponse_documentId_createdAt_id_idx" ON "AgreementResponse" ("documentId","createdAt" DESC,"id");--> statement-breakpoint
CREATE INDEX "AgreementResponse_documentId_acceptedAt_id_idx" ON "AgreementResponse" ("documentId","acceptedAt" DESC,"id" DESC);--> statement-breakpoint
CREATE UNIQUE INDEX "AgreementResponse_viewId_documentId_documentVersionId_key" ON "AgreementResponse" ("viewId","documentId","documentVersionId");--> statement-breakpoint
CREATE INDEX "AgreementResponse_viewId_createdAt_id_idx" ON "AgreementResponse" ("viewId","createdAt" DESC,"id");--> statement-breakpoint
CREATE UNIQUE INDEX "AgreementResponse_jti_key" ON "AgreementResponse" ("jti");--> statement-breakpoint
CREATE INDEX "CustomField_linkId_idx" ON "CustomField" ("linkId");--> statement-breakpoint
CREATE UNIQUE INDEX "CustomFieldResponse_viewId_key" ON "CustomFieldResponse" ("viewId");--> statement-breakpoint
CREATE INDEX "Link_agreementDocumentId_idx" ON "Link" ("agreementDocumentId");--> statement-breakpoint
CREATE INDEX "Link_dataRoomId_linkType_idx" ON "Link" ("dataRoomId","linkType");--> statement-breakpoint
CREATE INDEX "Link_documentId_idx" ON "Link" ("documentId");--> statement-breakpoint
CREATE UNIQUE INDEX "Link_domainId_key_key" ON "Link" ("domainId","key");--> statement-breakpoint
CREATE UNIQUE INDEX "Link_defaultDomain_key_key" ON "Link" ("key") WHERE "domainId" IS NULL AND "key" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "Link_fileRequestDataRoomNodeId_idx" ON "Link" ("fileRequestDataRoomNodeId");--> statement-breakpoint
CREATE INDEX "Link_fileRequestNodeId_idx" ON "Link" ("fileRequestNodeId");--> statement-breakpoint
CREATE INDEX "Link_groupId_idx" ON "Link" ("groupId");--> statement-breakpoint
CREATE INDEX "Link_name_trgm_idx" ON "Link" USING gin ("name" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "Link_key_trgm_idx" ON "Link" USING gin ("key" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "Link_key_lookup_idx" ON "Link" (lower(normalize("key", NFC))) WHERE "key" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "Link_domainId_key_lookup_idx" ON "Link" ("domainId",lower(normalize("key", NFC))) WHERE "key" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "Link_organizationId_isArchived_dataRoomId_updatedAt_id_idx" ON "Link" ("organizationId","isArchived","dataRoomId","updatedAt" DESC,"id");--> statement-breakpoint
CREATE INDEX "Link_organizationId_isArchived_documentId_updatedAt_id_idx" ON "Link" ("organizationId","isArchived","documentId","updatedAt" DESC,"id");--> statement-breakpoint
CREATE INDEX "Link_organizationId_isArchived_expiresAt_updatedAt_id_idx" ON "Link" ("organizationId","isArchived","expiresAt","updatedAt" DESC,"id");--> statement-breakpoint
CREATE INDEX "Link_organizationId_isArchived_groupId_updatedAt_id_idx" ON "Link" ("organizationId","isArchived","groupId","updatedAt" DESC,"id");--> statement-breakpoint
CREATE INDEX "Link_organizationId_isArchived_createdAt_id_idx" ON "Link" ("organizationId","isArchived","createdAt" DESC,"id" DESC);--> statement-breakpoint
CREATE INDEX "Link_organizationId_isArchived_updatedAt_id_idx" ON "Link" ("organizationId","isArchived","updatedAt" DESC,"id");--> statement-breakpoint
CREATE INDEX "Link_organizationId_viewsCount_updatedAt_id_idx" ON "Link" ("organizationId","viewsCount" DESC,"updatedAt" DESC,"id");--> statement-breakpoint
CREATE INDEX "Link_org_room_linkType_archived_active_name_createdAt_id_idx" ON "Link" ("organizationId","dataRoomId","linkType","isArchived","isActive","name","createdAt","id");--> statement-breakpoint
CREATE INDEX "Link_organizationId_parentLinkId_idx" ON "Link" ("organizationId","parentLinkId");--> statement-breakpoint
CREATE INDEX "Link_parentLinkId_idx" ON "Link" ("parentLinkId");--> statement-breakpoint
CREATE INDEX "Link_brandKitId_idx" ON "Link" ("brandKitId");--> statement-breakpoint
CREATE INDEX "Link_watermarkConfigId_idx" ON "Link" ("watermarkConfigId");--> statement-breakpoint
CREATE INDEX "Link_expiresAt_id_idx" ON "Link" ("expiresAt","id");--> statement-breakpoint
CREATE UNIQUE INDEX "LinkPreset_organizationId_isDefault_key" ON "LinkPreset" ("organizationId") WHERE "isDefault" = true;--> statement-breakpoint
CREATE INDEX "LinkPreset_organizationId_createdAt_id_idx" ON "LinkPreset" ("organizationId","createdAt" DESC,"id");--> statement-breakpoint
CREATE INDEX "LinkPreset_watermarkConfigId_idx" ON "LinkPreset" ("watermarkConfigId");--> statement-breakpoint
CREATE INDEX "LinkPreset_name_trgm_idx" ON "LinkPreset" USING gin ("name" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "LinkPreset_agreementDocumentId_idx" ON "LinkPreset" ("agreementDocumentId");--> statement-breakpoint
CREATE INDEX "LinkPreset_brandKitId_idx" ON "LinkPreset" ("brandKitId");--> statement-breakpoint
CREATE INDEX "watermarkConfig_organizationId_idx" ON "watermarkConfig" ("organizationId");--> statement-breakpoint
CREATE INDEX "LinkInvitationCampaign_linkId_createdAt_idx" ON "LinkInvitationCampaign" ("linkId","createdAt" DESC);--> statement-breakpoint
CREATE INDEX "LinkInvitationCampaign_organizationId_status_createdAt_idx" ON "LinkInvitationCampaign" ("organizationId","status","createdAt" DESC);--> statement-breakpoint
CREATE INDEX "LinkInvitationCampaign_templateId_idx" ON "LinkInvitationCampaign" ("templateId") WHERE "templateId" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "LinkInvitationCampaign_sentByUserId_idx" ON "LinkInvitationCampaign" ("sentByUserId");--> statement-breakpoint
CREATE INDEX "LinkInvitationCampaign_status_scheduledAt_idx" ON "LinkInvitationCampaign" ("status","scheduledAt");--> statement-breakpoint
CREATE UNIQUE INDEX "LinkInvitationRecipient_campaignId_recipientEmail_key" ON "LinkInvitationRecipient" ("campaignId","recipientEmail");--> statement-breakpoint
CREATE INDEX "LinkInvitationRecipient_campaignId_status_idx" ON "LinkInvitationRecipient" ("campaignId","status");--> statement-breakpoint
CREATE UNIQUE INDEX "LinkInvitationRecipient_childLinkId_key" ON "LinkInvitationRecipient" ("childLinkId");--> statement-breakpoint
CREATE UNIQUE INDEX "LinkInvitationRecipient_inviteTokenHash_key" ON "LinkInvitationRecipient" ("inviteTokenHash") WHERE "inviteTokenHash" <> '';--> statement-breakpoint
CREATE INDEX "LinkInvitationRecipient_recipientEmail_idx" ON "LinkInvitationRecipient" ("recipientEmail");--> statement-breakpoint
CREATE INDEX "LinkInvitationRecipient_resendId_idx" ON "LinkInvitationRecipient" ("resendId");--> statement-breakpoint
CREATE INDEX "LinkInvitationRecipient_viewerId_idx" ON "LinkInvitationRecipient" ("viewerId");--> statement-breakpoint
CREATE INDEX "LinkInvitationTemplate_organizationId_linkTypeContext_idx" ON "LinkInvitationTemplate" ("organizationId","linkTypeContext");--> statement-breakpoint
CREATE UNIQUE INDEX "LinkInvitationTemplate_org_context_default_key" ON "LinkInvitationTemplate" ("organizationId","linkTypeContext") WHERE "isDefault" = true AND "linkTypeContext" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "LinkInvitationTemplate_org_default_key" ON "LinkInvitationTemplate" ("organizationId") WHERE "isDefault" = true AND "linkTypeContext" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "OrganizationInvitationSettings_organizationId_key" ON "OrganizationInvitationSettings" ("organizationId");--> statement-breakpoint
CREATE UNIQUE INDEX "node_room_position_key" ON "node" ("dataRoomId",coalesce("parentId", '00000000-0000-0000-0000-000000000000'::uuid),"position") WHERE "spaceType" = 'DATAROOM' AND "status" = 'active';--> statement-breakpoint
CREATE UNIQUE INDEX "node_lib_position_key" ON "node" ("organizationId",coalesce("parentId", '00000000-0000-0000-0000-000000000000'::uuid),"position") WHERE "spaceType" = 'LIBRARY' AND "status" = 'active';--> statement-breakpoint
CREATE UNIQUE INDEX "node_room_document_active_key" ON "node" ("dataRoomId","documentId") WHERE "spaceType" = 'DATAROOM' AND "nodeType" = 'DOCUMENT' AND "status" = 'active';--> statement-breakpoint
CREATE UNIQUE INDEX "node_room_name_key" ON "node" ("dataRoomId",coalesce("parentId", '00000000-0000-0000-0000-000000000000'::uuid),"nameKey") WHERE "spaceType" = 'DATAROOM' AND "status" = 'active';--> statement-breakpoint
CREATE UNIQUE INDEX "node_lib_name_key" ON "node" ("organizationId",coalesce("parentId", '00000000-0000-0000-0000-000000000000'::uuid),"nameKey") WHERE "spaceType" = 'LIBRARY' AND "status" = 'active';--> statement-breakpoint
CREATE UNIQUE INDEX "node_lib_document_active_key" ON "node" ("documentId") WHERE "spaceType" = 'LIBRARY' AND "nodeType" = 'DOCUMENT' AND "status" = 'active';--> statement-breakpoint
CREATE UNIQUE INDEX "node_personal_position_key" ON "node" ("organizationId","ownerId",coalesce("parentId", '00000000-0000-0000-0000-000000000000'::uuid),"position") WHERE "spaceType" = 'PERSONAL' AND "status" = 'active';--> statement-breakpoint
CREATE UNIQUE INDEX "node_personal_name_key" ON "node" ("organizationId","ownerId",coalesce("parentId", '00000000-0000-0000-0000-000000000000'::uuid),"nameKey") WHERE "spaceType" = 'PERSONAL' AND "status" = 'active';--> statement-breakpoint
CREATE UNIQUE INDEX "node_personal_document_active_key" ON "node" ("ownerId","documentId") WHERE "spaceType" = 'PERSONAL' AND "nodeType" = 'DOCUMENT' AND "status" = 'active';--> statement-breakpoint
CREATE INDEX "node_room_parent_status_idx" ON "node" ("dataRoomId","parentId","status","position");--> statement-breakpoint
CREATE INDEX "node_lib_parent_status_idx" ON "node" ("organizationId","parentId","status","position");--> statement-breakpoint
CREATE INDEX "node_lib_parent_status_created_idx" ON "node" ("organizationId","parentId","status","createdAt" DESC NULLS LAST,"id") WHERE "spaceType" = 'LIBRARY';--> statement-breakpoint
CREATE INDEX "node_personal_parent_status_idx" ON "node" ("organizationId","ownerId","parentId","status","position");--> statement-breakpoint
CREATE INDEX "node_personal_created_idx" ON "node" ("organizationId","ownerId","createdAt" DESC,"id" DESC) WHERE "spaceType" = 'PERSONAL' AND "status" = 'active';--> statement-breakpoint
CREATE INDEX "node_org_folder_created_idx" ON "node" ("organizationId","createdAt" DESC,"id" DESC) WHERE "nodeType" = 'FOLDER' AND "status" = 'active';--> statement-breakpoint
CREATE INDEX "node_org_trash_idx" ON "node" ("organizationId","status","deletedAt");--> statement-breakpoint
CREATE INDEX "node_documentId_idx" ON "node" ("documentId");--> statement-breakpoint
CREATE INDEX "node_parentId_idx" ON "node" ("parentId");--> statement-breakpoint
CREATE INDEX "node_name_trgm_idx" ON "node" USING gin ("name" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "node_org_name_id_idx" ON "node" ("organizationId","name","id");--> statement-breakpoint
CREATE INDEX "node_dataRoomId_pendingReview_idx" ON "node" ("dataRoomId") WHERE "pendingReview" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "node_uploadedByViewerId_idx" ON "node" ("uploadedByViewerId") WHERE "uploadedByViewerId" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "node_createdBy_idx" ON "node" ("createdBy") WHERE "createdBy" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "node_updatedBy_idx" ON "node" ("updatedBy") WHERE "updatedBy" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "node_documentVersionId_idx" ON "node" ("documentVersionId");--> statement-breakpoint
CREATE UNIQUE INDEX "nodePermission_linkId_nodeId_key" ON "nodePermission" ("linkId","nodeId") WHERE "linkId" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "nodePermission_groupId_nodeId_key" ON "nodePermission" ("groupId","nodeId") WHERE "groupId" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "nodePermission_nodeId_idx" ON "nodePermission" ("nodeId");--> statement-breakpoint
CREATE INDEX "nodePermission_linkId_idx" ON "nodePermission" ("linkId");--> statement-breakpoint
CREATE INDEX "nodePermission_groupId_idx" ON "nodePermission" ("groupId");--> statement-breakpoint
CREATE INDEX "nodeTag_tagId_idx" ON "nodeTag" ("tagId");--> statement-breakpoint
CREATE INDEX "Notification_org_user_created_idx" ON "Notification" ("organizationId","userId","createdAt" DESC,"id" DESC);--> statement-breakpoint
CREATE INDEX "Notification_unread_idx" ON "Notification" ("organizationId","userId","createdAt" DESC) WHERE "readAt" IS NULL;--> statement-breakpoint
CREATE INDEX "Notification_unseen_idx" ON "Notification" ("organizationId","userId","createdAt" DESC) WHERE "readAt" IS NULL AND "seenAt" IS NULL;--> statement-breakpoint
CREATE INDEX "Notification_org_user_thread_idx" ON "Notification" ("organizationId","userId","subscriptionKey");--> statement-breakpoint
CREATE INDEX "Notification_org_user_category_idx" ON "Notification" ("organizationId","userId","category","createdAt" DESC);--> statement-breakpoint
CREATE INDEX "Notification_userId_idx" ON "Notification" ("userId");--> statement-breakpoint
CREATE INDEX "Notification_dataRoomId_idx" ON "Notification" ("dataRoomId");--> statement-breakpoint
CREATE INDEX "Notification_org_user_room_idx" ON "Notification" ("organizationId","userId","dataRoomId");--> statement-breakpoint
CREATE INDEX "Notification_expiresAt_idx" ON "Notification" ("expiresAt");--> statement-breakpoint
CREATE UNIQUE INDEX "Notification_org_user_dedupe_key" ON "Notification" ("organizationId","userId","dedupeKey");--> statement-breakpoint
CREATE INDEX "NotificationPreference_userId_idx" ON "NotificationPreference" ("userId");--> statement-breakpoint
CREATE UNIQUE INDEX "NotificationPreference_org_user_kind_key" ON "NotificationPreference" ("organizationId","userId","kind");--> statement-breakpoint
CREATE INDEX "Invitation_createdAt_idx" ON "Invitation" ("createdAt");--> statement-breakpoint
CREATE INDEX "Invitation_email_idx" ON "Invitation" ("email");--> statement-breakpoint
CREATE INDEX "Invitation_expiresAt_idx" ON "Invitation" ("expiresAt");--> statement-breakpoint
CREATE INDEX "Invitation_inviterId_idx" ON "Invitation" ("inviterId");--> statement-breakpoint
CREATE INDEX "Invitation_organizationId_email_status_idx" ON "Invitation" ("organizationId","email","status");--> statement-breakpoint
CREATE INDEX "Invitation_organizationId_status_createdAt_id_idx" ON "Invitation" ("organizationId","status","createdAt" DESC,"id");--> statement-breakpoint
CREATE INDEX "Invitation_organizationId_status_expiresAt_id_idx" ON "Invitation" ("organizationId","status","expiresAt","id");--> statement-breakpoint
CREATE INDEX "Invitation_status_idx" ON "Invitation" ("status");--> statement-breakpoint
CREATE INDEX "Invitation_resendId_idx" ON "Invitation" ("resendId");--> statement-breakpoint
CREATE INDEX "Invitation_tokenHash_idx" ON "Invitation" ("tokenHash");--> statement-breakpoint
CREATE INDEX "Member_organizationId_createdAt_id_idx" ON "Member" ("organizationId","createdAt" DESC,"id");--> statement-breakpoint
CREATE INDEX "Member_organizationId_role_createdAt_id_idx" ON "Member" ("organizationId","role","createdAt" DESC,"id");--> statement-breakpoint
CREATE UNIQUE INDEX "Member_organizationId_userId_key" ON "Member" ("organizationId","userId");--> statement-breakpoint
CREATE INDEX "Member_userId_idx" ON "Member" ("userId");--> statement-breakpoint
CREATE UNIQUE INDEX "OrgStorageCredential_organizationId_key" ON "OrgStorageCredential" ("organizationId");--> statement-breakpoint
CREATE INDEX "Organization_createdAt_idx" ON "Organization" ("createdAt");--> statement-breakpoint
CREATE UNIQUE INDEX "Organization_slug_key" ON "Organization" ("slug");--> statement-breakpoint
CREATE INDEX "StorageImportJob_organizationId_createdAt_idx" ON "StorageImportJob" ("organizationId","createdAt" DESC);--> statement-breakpoint
CREATE INDEX "StorageImportJob_status_updatedAt_idx" ON "StorageImportJob" ("status","updatedAt");--> statement-breakpoint
CREATE INDEX "StorageImportJob_createdById_idx" ON "StorageImportJob" ("createdById") WHERE "createdById" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "StorageImportJob_organizationId_status_idx" ON "StorageImportJob" ("organizationId","status");--> statement-breakpoint
CREATE UNIQUE INDEX "StorageImportedObject_org_bucket_endpoint_sourceKey_key" ON "StorageImportedObject" ("organizationId","bucket","endpoint","sourceKey");--> statement-breakpoint
CREATE INDEX "StorageImportedObject_documentId_idx" ON "StorageImportedObject" ("documentId");--> statement-breakpoint
CREATE UNIQUE INDEX "LinkPresetTag_linkPresetId_tagId_key" ON "LinkPresetTag" ("linkPresetId","tagId");--> statement-breakpoint
CREATE INDEX "LinkPresetTag_tagId_idx" ON "LinkPresetTag" ("tagId");--> statement-breakpoint
CREATE UNIQUE INDEX "LinkTag_linkId_tagId_key" ON "LinkTag" ("linkId","tagId");--> statement-breakpoint
CREATE INDEX "LinkTag_tagId_idx" ON "LinkTag" ("tagId");--> statement-breakpoint
CREATE INDEX "Tag_organizationId_createdAt_id_idx" ON "Tag" ("organizationId","createdAt" DESC,"id");--> statement-breakpoint
CREATE UNIQUE INDEX "Tag_organizationId_lower_normalize_name_key" ON "Tag" ("organizationId",lower(btrim(normalize("name", NFC))));--> statement-breakpoint
CREATE UNIQUE INDEX "Upload_key_key" ON "Upload" ("key");--> statement-breakpoint
CREATE INDEX "Upload_unclaimed_expiresAt_idx" ON "Upload" ("expiresAt") WHERE "claimedAt" IS NULL;--> statement-breakpoint
CREATE INDEX "Upload_organizationId_idx" ON "Upload" ("organizationId");--> statement-breakpoint
CREATE INDEX "Upload_createdById_idx" ON "Upload" ("createdById") WHERE "createdById" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "Upload_claimedAt_id_idx" ON "Upload" ("claimedAt","id") WHERE "claimedAt" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "Upload_expiresAt_id_idx" ON "Upload" ("expiresAt","id");--> statement-breakpoint
CREATE INDEX "Upload_consumedAt_id_idx" ON "Upload" ("consumedAt","id") WHERE "consumedAt" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "UserPreferences_userId_key" ON "UserPreferences" ("userId");--> statement-breakpoint
CREATE INDEX "View_dataRoomId_organizationId_isArchived_viewedAt_id_idx" ON "View" ("dataRoomId","organizationId","isArchived","viewedAt" DESC,"id" DESC);--> statement-breakpoint
CREATE INDEX "View_dataRoomViewId_idx" ON "View" ("dataRoomViewId");--> statement-breakpoint
CREATE INDEX "View_documentId_organizationId_isArchived_viewedAt_id_idx" ON "View" ("documentId","organizationId","isArchived","viewedAt" DESC,"id" DESC);--> statement-breakpoint
CREATE INDEX "View_documentId_organizationId_isArchived_lower_viewerEmail_idx" ON "View" ("documentId","organizationId","isArchived",lower("viewerEmail"));--> statement-breakpoint
CREATE INDEX "View_contact_aggregate_idx" ON "View" ("organizationId","viewerId","isArchived","viewedAt" DESC,"documentId","dataRoomId","linkId","viewType");--> statement-breakpoint
CREATE INDEX "View_viewerName_trgm_idx" ON "View" USING gin ("viewerName" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "View_viewerEmail_trgm_idx" ON "View" USING gin ("viewerEmail" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "View_linkId_dataRoomId_viewerId_viewType_viewedAt_idx" ON "View" ("linkId","dataRoomId","viewerId","viewType","viewedAt" DESC);--> statement-breakpoint
CREATE INDEX "View_linkId_organizationId_isArchived_viewedAt_id_idx" ON "View" ("linkId","organizationId","isArchived","viewedAt" DESC,"id" DESC);--> statement-breakpoint
CREATE INDEX "View_linkId_organizationId_isArchived_documentId_idx" ON "View" ("linkId","organizationId","isArchived","documentId");--> statement-breakpoint
CREATE INDEX "View_linkId_viewType_idx" ON "View" ("linkId","viewType");--> statement-breakpoint
CREATE INDEX "View_verificationSyncedAt_idx" ON "View" ("verificationSyncedAt" NULLS FIRST,"dataRoomId","viewedAt" NULLS FIRST,"id" NULLS FIRST);--> statement-breakpoint
CREATE INDEX "View_organizationId_id_idx" ON "View" ("organizationId","id");--> statement-breakpoint
CREATE INDEX "View_organizationId_isArchived_viewedAt_id_idx" ON "View" ("organizationId","isArchived","viewedAt" DESC,"id" DESC);--> statement-breakpoint
CREATE INDEX "View_organizationId_viewType_isArchived_viewedAt_id_idx" ON "View" ("organizationId","viewType","isArchived","viewedAt" DESC,"id" DESC);--> statement-breakpoint
CREATE INDEX "View_organizationId_linkId_id_idx" ON "View" ("organizationId","linkId","id");--> statement-breakpoint
CREATE INDEX "View_viewedAt_idx" ON "View" ("viewedAt" DESC);--> statement-breakpoint
CREATE INDEX "View_viewerId_documentId_idx" ON "View" ("viewerId","documentId");--> statement-breakpoint
CREATE INDEX "View_groupId_dataRoomId_organizationId_viewType_viewedAt_idx" ON "View" ("groupId","dataRoomId","organizationId","viewType","viewedAt" DESC);--> statement-breakpoint
CREATE INDEX "View_viewerEmail_idx" ON "View" ("viewerEmail");--> statement-breakpoint
CREATE INDEX "View_org_lower_viewerEmail_id_idx" ON "View" ("organizationId",lower("viewerEmail"),"id");--> statement-breakpoint
CREATE UNIQUE INDEX "Viewer_organizationId_email_key" ON "Viewer" ("organizationId","email");--> statement-breakpoint
CREATE INDEX "Viewer_organizationId_isArchived_createdAt_id_idx" ON "Viewer" ("organizationId","isArchived","createdAt" DESC,"id" DESC);--> statement-breakpoint
CREATE INDEX "Viewer_organizationId_isArchived_email_id_idx" ON "Viewer" ("organizationId","isArchived","email","id");--> statement-breakpoint
CREATE INDEX "Viewer_org_lower_email_id_idx" ON "Viewer" ("organizationId",lower("email"),"id" DESC);--> statement-breakpoint
CREATE INDEX "Viewer_tags_gin_idx" ON "Viewer" USING gin ("tags");--> statement-breakpoint
CREATE INDEX "Viewer_email_trgm_idx" ON "Viewer" USING gin ("email" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "Viewer_organizationId_viewsCount_idx" ON "Viewer" ("organizationId","viewsCount" DESC,"id");--> statement-breakpoint
CREATE INDEX "Viewer_organizationId_uploadsCount_idx" ON "Viewer" ("organizationId","uploadsCount" DESC,"id");--> statement-breakpoint
CREATE INDEX "Viewer_organizationId_lastViewedAt_idx" ON "Viewer" ("organizationId","lastViewedAt" DESC,"id");--> statement-breakpoint
CREATE INDEX "ViewerGroup_dataRoomId_idx" ON "ViewerGroup" ("dataRoomId");--> statement-breakpoint
CREATE INDEX "ViewerGroup_organizationId_archivedAt_createdAt_id_idx" ON "ViewerGroup" ("organizationId","archivedAt","createdAt" DESC,"id" DESC);--> statement-breakpoint
CREATE INDEX "ViewerGroup_organizationId_dataRoomId_createdAt_id_idx" ON "ViewerGroup" ("organizationId","dataRoomId","archivedAt","createdAt" DESC,"id" DESC);--> statement-breakpoint
CREATE INDEX "ViewerGroup_org_room_active_createdAt_id_idx" ON "ViewerGroup" ("organizationId","dataRoomId","createdAt" DESC,"id" DESC) WHERE "archivedAt" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "ViewerGroup_active_name_key" ON "ViewerGroup" ("organizationId",coalesce("dataRoomId", '00000000-0000-0000-0000-000000000000'::uuid),lower("name")) WHERE "archivedAt" is null;--> statement-breakpoint
CREATE INDEX "ViewerGroup_tags_gin_idx" ON "ViewerGroup" USING gin ("tags");--> statement-breakpoint
CREATE INDEX "ViewerGroupMembership_groupId_createdAt_id_idx" ON "ViewerGroupMembership" ("groupId","createdAt" DESC,"id" DESC);--> statement-breakpoint
CREATE UNIQUE INDEX "ViewerGroupMembership_groupId_viewerId_key" ON "ViewerGroupMembership" ("groupId","viewerId");--> statement-breakpoint
CREATE INDEX "ViewerGroupMembership_viewerId_idx" ON "ViewerGroupMembership" ("viewerId");--> statement-breakpoint
CREATE INDEX "WebhookDelivery_webhookId_createdAt_id_idx" ON "WebhookDelivery" ("webhookId","createdAt" DESC,"id" DESC);--> statement-breakpoint
CREATE INDEX "WebhookDelivery_webhookId_eventName_createdAt_id_idx" ON "WebhookDelivery" ("webhookId","eventName","createdAt" DESC,"id" DESC);--> statement-breakpoint
CREATE INDEX "WebhookDelivery_createdAt_idx" ON "WebhookDelivery" ("createdAt");--> statement-breakpoint
CREATE INDEX "WebhookDelivery_organizationId_idx" ON "WebhookDelivery" ("organizationId");--> statement-breakpoint
CREATE INDEX "WebhookDelivery_pending_eventId_idx" ON "WebhookDelivery" ("eventId") WHERE "status" = 'pending';--> statement-breakpoint
CREATE INDEX "WebhookDelivery_running_lastAttemptAt_idx" ON "WebhookDelivery" ("lastAttemptAt") WHERE "status" = 'running';--> statement-breakpoint
CREATE INDEX "WebhookDelivery_pending_updatedAt_idx" ON "WebhookDelivery" ("updatedAt") WHERE "status" in ('pending', 'retrying');--> statement-breakpoint
CREATE UNIQUE INDEX "WebhookDeliveryAttempt_deliveryId_attemptNo_key" ON "WebhookDeliveryAttempt" ("deliveryId","attemptNo");--> statement-breakpoint
CREATE INDEX "WebhookDeliveryAttempt_organizationId_createdAt_idx" ON "WebhookDeliveryAttempt" ("organizationId","createdAt" DESC);--> statement-breakpoint
CREATE INDEX "WebhookEndpoint_createdAt_idx" ON "WebhookEndpoint" ("createdAt");--> statement-breakpoint
CREATE INDEX "WebhookEndpoint_organizationId_createdAt_id_idx" ON "WebhookEndpoint" ("organizationId","createdAt" DESC,"id" DESC);--> statement-breakpoint
CREATE INDEX "WebhookEndpoint_operations_idx" ON "WebhookEndpoint" USING gin ("operations");--> statement-breakpoint
CREATE INDEX "WebhookOutbox_organizationId_createdAt_id_idx" ON "WebhookOutbox" ("organizationId","createdAt" DESC,"id");--> statement-breakpoint
CREATE INDEX "WebhookOutbox_pending_createdAt_idx" ON "WebhookOutbox" ("createdAt") WHERE "relayedAt" IS NULL AND "deadLetteredAt" IS NULL;--> statement-breakpoint
CREATE INDEX "WebhookOutbox_relayedAt_idx" ON "WebhookOutbox" ("relayedAt") WHERE "relayedAt" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "WebhookOutbox_deadLetteredAt_idx" ON "WebhookOutbox" ("deadLetteredAt") WHERE "deadLetteredAt" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "Account" ADD CONSTRAINT "Account_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "Passkey" ADD CONSTRAINT "Passkey_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "twoFactor" ADD CONSTRAINT "twoFactor_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "ApiKey" ADD CONSTRAINT "ApiKey_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "ApiKey" ADD CONSTRAINT "ApiKey_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "ApiKey" ADD CONSTRAINT "ApiKey_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "ApiKeyAudit" ADD CONSTRAINT "ApiKeyAudit_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "ApiKeyAudit" ADD CONSTRAINT "ApiKeyAudit_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "BillingCustomer" ADD CONSTRAINT "BillingCustomer_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "BillingEntitlement" ADD CONSTRAINT "BillingEntitlement_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "BillingEntitlement" ADD CONSTRAINT "BillingEntitlement_stripeCustomerId_fkey" FOREIGN KEY ("stripeCustomerId") REFERENCES "BillingCustomer"("stripeCustomerId") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "OrgSubscription" ADD CONSTRAINT "OrgSubscription_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "BrandKit" ADD CONSTRAINT "BrandKit_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "BulkDownloadArchive" ADD CONSTRAINT "BulkDownloadArchive_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "dataRoom" ADD CONSTRAINT "dataRoom_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "dataRoom" ADD CONSTRAINT "dataRoom_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "dataRoomExcludedMember" ADD CONSTRAINT "dataRoomExcludedMember_dataRoomId_fkey" FOREIGN KEY ("dataRoomId") REFERENCES "dataRoom"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "dataRoomExcludedMember" ADD CONSTRAINT "dataRoomExcludedMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "dataRoomBoardItem" ADD CONSTRAINT "dataRoomBoardItem_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "dataRoomBoardItem" ADD CONSTRAINT "dataRoomBoardItem_dataRoomId_fkey" FOREIGN KEY ("dataRoomId") REFERENCES "dataRoom"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "dataRoomBoardItem" ADD CONSTRAINT "dataRoomBoardItem_parentItemId_fkey" FOREIGN KEY ("parentItemId") REFERENCES "dataRoomBoardItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "dataRoomBoardItem" ADD CONSTRAINT "dataRoomBoardItem_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "dataRoomBoardSection"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "dataRoomBoardItemAction" ADD CONSTRAINT "dataRoomBoardItemAction_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "document"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "dataRoomBoardItemAction" ADD CONSTRAINT "dataRoomBoardItemAction_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "dataRoomBoardItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "dataRoomBoardItemAction" ADD CONSTRAINT "dataRoomBoardItemAction_uploadNodeId_fkey" FOREIGN KEY ("uploadNodeId") REFERENCES "node"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "dataRoomBoardItemAssignee" ADD CONSTRAINT "dataRoomBoardItemAssignee_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "dataRoomBoardItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "dataRoomBoardItemAssignee" ADD CONSTRAINT "dataRoomBoardItemAssignee_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "dataRoomBoardItemComment" ADD CONSTRAINT "dataRoomBoardItemComment_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "dataRoomBoardItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "dataRoomBoardItemComment" ADD CONSTRAINT "dataRoomBoardItemComment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "dataRoomBoardItemSubmission" ADD CONSTRAINT "dataRoomBoardItemSubmission_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "dataRoomBoardItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "dataRoomBoardItemSubmission" ADD CONSTRAINT "dataRoomBoardItemSubmission_dataRoomId_fkey" FOREIGN KEY ("dataRoomId") REFERENCES "dataRoom"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "dataRoomBoardItemSubmission" ADD CONSTRAINT "dataRoomBoardItemSubmission_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "document"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "dataRoomBoardItemSubmission" ADD CONSTRAINT "dataRoomBoardItemSubmission_linkId_fkey" FOREIGN KEY ("linkId") REFERENCES "Link"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "dataRoomBoardItemSubmission" ADD CONSTRAINT "dataRoomBoardItemSubmission_viewerId_fkey" FOREIGN KEY ("viewerId") REFERENCES "Viewer"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "dataRoomBoardItemSubmission" ADD CONSTRAINT "dataRoomBoardItemSubmission_reviewedByUserId_fkey" FOREIGN KEY ("reviewedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "dataRoomBoardItemSubmission" ADD CONSTRAINT "dataRoomBoardItemSubmission_supersededBySubmissionId_fkey" FOREIGN KEY ("supersededBySubmissionId") REFERENCES "dataRoomBoardItemSubmission"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "dataRoomBoardSection" ADD CONSTRAINT "dataRoomBoardSection_dataRoomId_fkey" FOREIGN KEY ("dataRoomId") REFERENCES "dataRoom"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "dataRoomLinkBoardSection" ADD CONSTRAINT "dataRoomLinkBoardSection_linkId_fkey" FOREIGN KEY ("linkId") REFERENCES "Link"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "dataRoomLinkBoardSection" ADD CONSTRAINT "dataRoomLinkBoardSection_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "dataRoomBoardSection"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "dataRoomAnswer" ADD CONSTRAINT "dataRoomAnswer_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "dataRoomQuestion"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "dataRoomAnswer" ADD CONSTRAINT "dataRoomAnswer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "dataRoomQuestion" ADD CONSTRAINT "dataRoomQuestion_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "dataRoomQuestion" ADD CONSTRAINT "dataRoomQuestion_dataRoomId_fkey" FOREIGN KEY ("dataRoomId") REFERENCES "dataRoom"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "dataRoomQuestion" ADD CONSTRAINT "dataRoomQuestion_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "document"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "dataRoomQuestion" ADD CONSTRAINT "dataRoomQuestion_nodeId_fkey" FOREIGN KEY ("nodeId") REFERENCES "node"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "dataRoomQuestion" ADD CONSTRAINT "dataRoomQuestion_publishedById_fkey" FOREIGN KEY ("publishedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "dataRoomQuestion" ADD CONSTRAINT "dataRoomQuestion_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "dataRoomQuestion" ADD CONSTRAINT "dataRoomQuestion_viewerId_fkey" FOREIGN KEY ("viewerId") REFERENCES "Viewer"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "dataRoomQuestion" ADD CONSTRAINT "dataRoomQuestion_linkId_fkey" FOREIGN KEY ("linkId") REFERENCES "Link"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "DocumentVersion" ADD CONSTRAINT "DocumentVersion_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "DocumentVersion" ADD CONSTRAINT "DocumentVersion_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "document"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "DocumentVersionOperation" ADD CONSTRAINT "DocumentVersionOperation_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "DocumentVersionOperation" ADD CONSTRAINT "DocumentVersionOperation_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "document"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "DocumentVersionOperation" ADD CONSTRAINT "DocumentVersionOperation_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "document" ADD CONSTRAINT "document_sourceViewId_View_id_fkey" FOREIGN KEY ("sourceViewId") REFERENCES "View"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "document" ADD CONSTRAINT "document_sourceLinkId_Link_id_fkey" FOREIGN KEY ("sourceLinkId") REFERENCES "Link"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "document" ADD CONSTRAINT "document_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "document" ADD CONSTRAINT "document_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "document" ADD CONSTRAINT "document_uploadedByViewerId_fkey" FOREIGN KEY ("uploadedByViewerId") REFERENCES "Viewer"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "page" ADD CONSTRAINT "page_documentVersionId_fkey" FOREIGN KEY ("documentVersionId") REFERENCES "DocumentVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "Domain" ADD CONSTRAINT "Domain_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "AgreementResponse" ADD CONSTRAINT "AgreementResponse_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "AgreementResponse" ADD CONSTRAINT "AgreementResponse_documentVersionId_fkey" FOREIGN KEY ("documentVersionId") REFERENCES "DocumentVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "AgreementResponse" ADD CONSTRAINT "AgreementResponse_viewId_fkey" FOREIGN KEY ("viewId") REFERENCES "View"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "CustomField" ADD CONSTRAINT "CustomField_linkId_fkey" FOREIGN KEY ("linkId") REFERENCES "Link"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "CustomFieldResponse" ADD CONSTRAINT "CustomFieldResponse_viewId_fkey" FOREIGN KEY ("viewId") REFERENCES "View"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "Link" ADD CONSTRAINT "Link_agreementDocumentId_fkey" FOREIGN KEY ("agreementDocumentId") REFERENCES "document"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "Link" ADD CONSTRAINT "Link_dataRoomId_fkey" FOREIGN KEY ("dataRoomId") REFERENCES "dataRoom"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "Link" ADD CONSTRAINT "Link_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "document"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "Link" ADD CONSTRAINT "Link_domainId_fkey" FOREIGN KEY ("domainId") REFERENCES "Domain"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "Link" ADD CONSTRAINT "Link_fileRequestDataRoomNodeId_fkey" FOREIGN KEY ("fileRequestDataRoomNodeId") REFERENCES "node"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "Link" ADD CONSTRAINT "Link_fileRequestNodeId_fkey" FOREIGN KEY ("fileRequestNodeId") REFERENCES "node"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "Link" ADD CONSTRAINT "Link_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "ViewerGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "Link" ADD CONSTRAINT "Link_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "Link" ADD CONSTRAINT "Link_parentLinkId_fkey" FOREIGN KEY ("parentLinkId") REFERENCES "Link"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "Link" ADD CONSTRAINT "Link_watermarkConfigId_fkey" FOREIGN KEY ("watermarkConfigId") REFERENCES "watermarkConfig"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "Link" ADD CONSTRAINT "Link_brandKitId_fkey" FOREIGN KEY ("brandKitId") REFERENCES "BrandKit"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "LinkPreset" ADD CONSTRAINT "LinkPreset_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "LinkPreset" ADD CONSTRAINT "LinkPreset_agreementDocumentId_fkey" FOREIGN KEY ("agreementDocumentId") REFERENCES "document"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "LinkPreset" ADD CONSTRAINT "LinkPreset_watermarkConfigId_fkey" FOREIGN KEY ("watermarkConfigId") REFERENCES "watermarkConfig"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "LinkPreset" ADD CONSTRAINT "LinkPreset_brandKitId_fkey" FOREIGN KEY ("brandKitId") REFERENCES "BrandKit"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "watermarkConfig" ADD CONSTRAINT "watermarkConfig_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "LinkInvitationCampaign" ADD CONSTRAINT "LinkInvitationCampaign_linkId_fkey" FOREIGN KEY ("linkId") REFERENCES "Link"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "LinkInvitationCampaign" ADD CONSTRAINT "LinkInvitationCampaign_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "LinkInvitationCampaign" ADD CONSTRAINT "LinkInvitationCampaign_sentByUserId_fkey" FOREIGN KEY ("sentByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "LinkInvitationCampaign" ADD CONSTRAINT "LinkInvitationCampaign_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "LinkInvitationTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "LinkInvitationRecipient" ADD CONSTRAINT "LinkInvitationRecipient_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "LinkInvitationCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "LinkInvitationRecipient" ADD CONSTRAINT "LinkInvitationRecipient_childLinkId_fkey" FOREIGN KEY ("childLinkId") REFERENCES "Link"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "LinkInvitationRecipient" ADD CONSTRAINT "LinkInvitationRecipient_viewerId_fkey" FOREIGN KEY ("viewerId") REFERENCES "Viewer"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "LinkInvitationTemplate" ADD CONSTRAINT "LinkInvitationTemplate_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "OrganizationInvitationSettings" ADD CONSTRAINT "OrganizationInvitationSettings_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "node" ADD CONSTRAINT "node_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "node" ADD CONSTRAINT "node_dataRoomId_fkey" FOREIGN KEY ("dataRoomId") REFERENCES "dataRoom"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "node" ADD CONSTRAINT "node_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "document"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "node" ADD CONSTRAINT "node_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "node"("id") ON DELETE RESTRICT ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "node" ADD CONSTRAINT "node_documentVersionId_fkey" FOREIGN KEY ("documentVersionId") REFERENCES "DocumentVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "node" ADD CONSTRAINT "node_uploadedByViewerId_fkey" FOREIGN KEY ("uploadedByViewerId") REFERENCES "Viewer"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "node" ADD CONSTRAINT "node_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "node" ADD CONSTRAINT "node_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "node" ADD CONSTRAINT "node_updatedBy_fkey" FOREIGN KEY ("updatedBy") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "nodePermission" ADD CONSTRAINT "nodePermission_linkId_fkey" FOREIGN KEY ("linkId") REFERENCES "Link"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "nodePermission" ADD CONSTRAINT "nodePermission_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "ViewerGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "nodePermission" ADD CONSTRAINT "nodePermission_nodeId_fkey" FOREIGN KEY ("nodeId") REFERENCES "node"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "nodeTag" ADD CONSTRAINT "nodeTag_nodeId_fkey" FOREIGN KEY ("nodeId") REFERENCES "node"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "nodeTag" ADD CONSTRAINT "nodeTag_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "Tag"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_dataRoomId_fkey" FOREIGN KEY ("dataRoomId") REFERENCES "dataRoom"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "NotificationPreference" ADD CONSTRAINT "NotificationPreference_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "NotificationPreference" ADD CONSTRAINT "NotificationPreference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "Invitation" ADD CONSTRAINT "Invitation_inviterId_fkey" FOREIGN KEY ("inviterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "Invitation" ADD CONSTRAINT "Invitation_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "Member" ADD CONSTRAINT "Member_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "Member" ADD CONSTRAINT "Member_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "OrgStorageCredential" ADD CONSTRAINT "OrgStorageCredential_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "StorageImportJob" ADD CONSTRAINT "StorageImportJob_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "StorageImportJob" ADD CONSTRAINT "StorageImportJob_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "StorageImportedObject" ADD CONSTRAINT "StorageImportedObject_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "StorageImportedObject" ADD CONSTRAINT "StorageImportedObject_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "document"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "LinkPresetTag" ADD CONSTRAINT "LinkPresetTag_linkPresetId_fkey" FOREIGN KEY ("linkPresetId") REFERENCES "LinkPreset"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "LinkPresetTag" ADD CONSTRAINT "LinkPresetTag_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "Tag"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "LinkTag" ADD CONSTRAINT "LinkTag_linkId_fkey" FOREIGN KEY ("linkId") REFERENCES "Link"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "LinkTag" ADD CONSTRAINT "LinkTag_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "Tag"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "Tag" ADD CONSTRAINT "Tag_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "Upload" ADD CONSTRAINT "Upload_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "Upload" ADD CONSTRAINT "Upload_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "UserPreferences" ADD CONSTRAINT "UserPreferences_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "View" ADD CONSTRAINT "View_dataRoomId_fkey" FOREIGN KEY ("dataRoomId") REFERENCES "dataRoom"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "View" ADD CONSTRAINT "View_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "document"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "View" ADD CONSTRAINT "View_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "ViewerGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "View" ADD CONSTRAINT "View_linkId_fkey" FOREIGN KEY ("linkId") REFERENCES "Link"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "View" ADD CONSTRAINT "View_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "View" ADD CONSTRAINT "View_viewerId_fkey" FOREIGN KEY ("viewerId") REFERENCES "Viewer"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "Viewer" ADD CONSTRAINT "Viewer_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "ViewerGroup" ADD CONSTRAINT "ViewerGroup_dataRoomId_fkey" FOREIGN KEY ("dataRoomId") REFERENCES "dataRoom"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "ViewerGroup" ADD CONSTRAINT "ViewerGroup_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "ViewerGroupMembership" ADD CONSTRAINT "ViewerGroupMembership_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "ViewerGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "ViewerGroupMembership" ADD CONSTRAINT "ViewerGroupMembership_viewerId_fkey" FOREIGN KEY ("viewerId") REFERENCES "Viewer"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "WebhookDelivery" ADD CONSTRAINT "WebhookDelivery_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "WebhookDelivery" ADD CONSTRAINT "WebhookDelivery_webhookId_fkey" FOREIGN KEY ("webhookId") REFERENCES "WebhookEndpoint"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "WebhookDeliveryAttempt" ADD CONSTRAINT "WebhookDeliveryAttempt_deliveryId_fkey" FOREIGN KEY ("deliveryId") REFERENCES "WebhookDelivery"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "WebhookDeliveryAttempt" ADD CONSTRAINT "WebhookDeliveryAttempt_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "WebhookEndpoint" ADD CONSTRAINT "WebhookEndpoint_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "WebhookOutbox" ADD CONSTRAINT "WebhookOutbox_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
--> statement-breakpoint
-- Fractional-index keys must sort byte-exact (same as JS / COLLATE "C").
ALTER TABLE "node" ALTER COLUMN "position" TYPE text COLLATE "C";
--> statement-breakpoint
ALTER TABLE "dataRoomBoardItem" ALTER COLUMN "orderIndex" TYPE text COLLATE "C";
--> statement-breakpoint
-- Optimistic concurrency: rowVersion bumps only on real changes (counter columns
-- passed as TG_ARGV and updatedAt are ignored).
CREATE OR REPLACE FUNCTION bump_row_version() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  old_row jsonb := to_jsonb(OLD) - 'rowVersion';
  new_row jsonb := to_jsonb(NEW) - 'rowVersion';
BEGIN
  IF old_row = new_row THEN
    RETURN NEW;
  END IF;
  IF (old_row - TG_ARGV - 'updatedAt') = (new_row - TG_ARGV - 'updatedAt') THEN
    RETURN NEW;
  END IF;
  NEW."rowVersion" := OLD."rowVersion" + 1;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER "dataRoom_row_version" BEFORE UPDATE ON "dataRoom"
  FOR EACH ROW EXECUTE FUNCTION bump_row_version();
--> statement-breakpoint
CREATE TRIGGER "document_row_version" BEFORE UPDATE ON "document"
  FOR EACH ROW EXECUTE FUNCTION bump_row_version('viewCount', 'linkCount');
--> statement-breakpoint
CREATE TRIGGER "Link_row_version" BEFORE UPDATE ON "Link"
  FOR EACH ROW EXECUTE FUNCTION bump_row_version('viewsCount');
--> statement-breakpoint
CREATE TRIGGER "node_row_version" BEFORE UPDATE ON "node"
  FOR EACH ROW EXECUTE FUNCTION bump_row_version('position', 'indexNumber');
--> statement-breakpoint
CREATE TRIGGER "ViewerGroup_row_version" BEFORE UPDATE ON "ViewerGroup"
  FOR EACH ROW EXECUTE FUNCTION bump_row_version();
--> statement-breakpoint
CREATE TRIGGER "WebhookEndpoint_row_version" BEFORE UPDATE ON "WebhookEndpoint"
  FOR EACH ROW EXECUTE FUNCTION bump_row_version('consecutiveFailures', 'failingSince', 'previousSecret');
--> statement-breakpoint
--> statement-breakpoint
-- Terminal invitation transitions are bookkeeping, not new access: an org
-- whose access is suspended must still be able to expire, decline or cancel a
-- pending invite. Enforcing on them aborted the whole expiry sweep (one row
-- poisoned the batch) and left invitees unable to decline or cancel.
CREATE OR REPLACE FUNCTION "enforce_org_access"() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD."status" = 'pending'
       AND NEW."status" IN ('expired', 'declined', 'cancelled') THEN
      RETURN NEW;
    END IF;
  END IF;
  IF EXISTS (
    SELECT 1 FROM "OrgSubscription" s
    WHERE s."organizationId" = NEW."organizationId"
      AND (s."accessDeniedAt" IS NOT NULL OR s."suspendedAt" IS NOT NULL)
  ) THEN
    RAISE EXCEPTION 'Organization access is denied'
      USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER "org_access_member"
  BEFORE INSERT ON "Member"
  FOR EACH ROW EXECUTE FUNCTION "enforce_org_access"();--> statement-breakpoint
CREATE TRIGGER "org_access_invitation"
  BEFORE INSERT OR UPDATE OF "status", "expiresAt" ON "Invitation"
  FOR EACH ROW EXECUTE FUNCTION "enforce_org_access"();
