import type { PlanKey } from "./data.js";

type FeatureValues = Record<PlanKey, string | number>;

/** Comparison-row keys as a closed union: copy can be reworded, and a typo is a compile error. */
export type ComparisonFeatureKey =
  | "userSeats"
  | "extraUsers"
  | "organizations"
  | "visitors"
  | "supportedLanguages"
  | "passkeyLogin"
  | "storageRegions"
  | "personalStorage"
  | "documents"
  | "folders"
  | "uploadSize"
  | "bulkUpload"
  | "autoUnzip"
  | "datarooms"
  | "links"
  | "versions"
  | "versionRestore"
  | "trashRecovery"
  | "documentSearch"
  | "fileTypePdf"
  | "fileTypeDocx"
  | "fileTypeSheet"
  | "fileTypeSlide"
  | "fileTypeImage"
  | "fileTypeAudio"
  | "fileTypeVideo"
  | "fileTypeCad"
  | "fileTypeArchive"
  | "fileTypeMap"
  | "fileTypeEmail"
  | "notionSync"
  | "linkPassword"
  | "emailProtected"
  | "emailOtp"
  | "emailAllowList"
  | "emailBlockList"
  | "linkExpiry"
  | "downloadControl"
  | "linkRetarget"
  | "indexFile"
  | "watermarking"
  | "screenshotProtection"
  | "screenFencing"
  | "oneClickNda"
  | "collect"
  | "viewerManagedUploads"
  | "documentTextSearch"
  | "linkNotify"
  | "emailInvites"
  | "emailInviteTemplates"
  | "emailInviteCampaigns"
  | "customFields"
  | "linkPresets"
  | "watermarkPresets"
  | "whiteLabeling"
  | "sso"
  | "tags"
  | "linkSlug"
  | "docLinkDomain"
  | "roomLinkDomain"
  | "metaTitle"
  | "metaDescription"
  | "metaImage"
  | "metaFavicon"
  | "analyticsRetention"
  | "unlimitedViewHistory"
  | "excludeInternalVisits"
  | "viewerLocation"
  | "dataroomAnalytics"
  | "dataroomViewerLog"
  | "fullAuditLogs"
  | "dataroomGroups"
  | "groupLinks"
  | "granularPermissions"
  | "globalPermissions"
  | "dualView"
  | "qa"
  | "tasks"
  | "duplicateDataroom"
  | "groupAnalytics"
  | "pauseWhenMuted"
  | "disableSpeedChange"
  | "disableFastForward"
  | "integrations"
  | "emailSupport"
  | "onboardingTour"
  | "support48h"
  | "support24h"
  | "migrationSupport"
  | "virtualSupport"
  | "featureRequestSupport";

export interface ComparisonFeature {
  /** Stable identifier; the display name is copy and may be reworded, but code refers to the key. */
  key: ComparisonFeatureKey;
  name: string;
  values: FeatureValues;
  contactUs?: boolean;
}

interface FeatureCategory {
  title: string;
  features: ComparisonFeature[];
}

// Grouped by viewer mindset: access → capabilities → viewing → admin → oversight.
export const FEATURE_DATA: FeatureCategory[] = [
  {
    title: "User & Billing",
    features: [
      {
        key: "userSeats",
        name: "User Seats",
        values: {
          personal: 1,
          pro: 2,
          business: 2,
          businessPlus: 3,
          advanced: 5,
        },
      },
      {
        key: "extraUsers",
        name: "Extra users",
        values: {
          personal: "Unlimited",
          pro: "Unlimited",
          business: "Unlimited",
          businessPlus: "Unlimited",
          advanced: "Unlimited",
        },
      },
      {
        key: "organizations",
        name: "Organizations",
        values: {
          personal: "Unlimited",
          pro: "Unlimited",
          business: "Unlimited",
          businessPlus: "Unlimited",
          advanced: "Unlimited",
        },
      },
      {
        key: "visitors",
        name: "Visitors",
        values: {
          personal: "Unlimited",
          pro: "Unlimited",
          business: "Unlimited",
          businessPlus: "Unlimited",
          advanced: "Unlimited",
        },
      },
      {
        key: "supportedLanguages",
        name: "25+ supported languages",
        values: {
          personal: 1,
          pro: 1,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "passkeyLogin",
        name: "Passkey login",
        values: {
          personal: 1,
          pro: 1,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
    ],
  },
  {
    title: "Storage & Structure",
    features: [
      {
        key: "storageRegions",
        name: "Storage regions",
        values: {
          personal: 1,
          pro: 1,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "personalStorage",
        name: "Personal storage",
        values: {
          personal: 0,
          pro: 0,
          business: 0,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "documents",
        name: "Documents",
        values: {
          personal: 300,
          pro: 1000,
          business: "1500 / room",
          businessPlus: "3500 / room",
          advanced: "4500 / room",
        },
      },
      {
        key: "folders",
        name: "Folders",
        values: {
          personal: 50,
          pro: "Unlimited",
          business: "Unlimited",
          businessPlus: "Unlimited",
          advanced: "Unlimited",
        },
      },
      {
        key: "uploadSize",
        name: "Upload Size",
        values: {
          personal: "2GB",
          pro: "10GB",
          business: "10GB",
          businessPlus: "15GB",
          advanced: "25GB",
        },
      },
      {
        key: "bulkUpload",
        name: "Bulk Upload",
        values: {
          personal: 1,
          pro: 1,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "autoUnzip",
        name: "Unzip Archives",
        values: {
          personal: 0,
          pro: 0,
          business: 0,
          businessPlus: 0,
          advanced: 1,
        },
      },
      {
        key: "datarooms",
        name: "Datarooms",
        values: {
          personal: 0,
          pro: 0,
          business: 50,
          businessPlus: "Unlimited",
          advanced: "Unlimited",
        },
      },
      {
        key: "links",
        name: "Links",
        values: {
          personal: "Unlimited",
          pro: "Unlimited",
          business: "Unlimited",
          businessPlus: "Unlimited",
          advanced: "Unlimited",
        },
      },
      {
        key: "versions",
        name: "Versioning",
        values: {
          personal: 5,
          pro: 25,
          business: 50,
          businessPlus: "Unlimited",
          advanced: "Unlimited",
        },
      },
      {
        key: "versionRestore",
        name: "Version restore",
        values: {
          personal: 0,
          pro: 0,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "trashRecovery",
        name: "Trash Management",
        values: {
          personal: 0,
          pro: 1,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "documentSearch",
        name: "Search in Documents",
        values: {
          personal: 0,
          pro: 1,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
    ],
  },
  {
    title: "File Support",
    features: [
      {
        key: "fileTypePdf",
        name: "PDF",
        values: {
          personal: 1,
          pro: 1,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "fileTypeDocx",
        name: "Documents",
        values: {
          personal: 1,
          pro: 1,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "fileTypeSheet",
        name: "Spreadsheets",
        values: {
          personal: 0,
          pro: 1,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "fileTypeSlide",
        name: "Presentations",
        values: {
          personal: 1,
          pro: 1,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "fileTypeImage",
        name: "Images",
        values: {
          personal: 1,
          pro: 1,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "fileTypeAudio",
        name: "Audio",
        values: {
          personal: 0,
          pro: 1,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "fileTypeVideo",
        name: "Video",
        values: {
          personal: 0,
          pro: 1,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "fileTypeCad",
        name: "CAD",
        values: {
          personal: 0,
          pro: 0,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "fileTypeArchive",
        name: "Archives (download only)",
        values: {
          personal: 0,
          pro: 0,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "fileTypeMap",
        name: "Maps (download only)",
        values: {
          personal: 0,
          pro: 0,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "fileTypeEmail",
        name: "Email (download only)",
        values: {
          personal: 0,
          pro: 0,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "notionSync",
        name: "Sync Notion link sharing",
        values: {
          personal: 1,
          pro: 1,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
    ],
  },
  {
    title: "Link Operations & Security",
    features: [
      {
        key: "linkPassword",
        name: "Password Protection",
        values: {
          personal: 1,
          pro: 1,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "emailProtected",
        name: "Email Protection (Email Required)",
        values: {
          personal: 1,
          pro: 1,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "emailOtp",
        name: "Email OTP Authentication",
        values: {
          personal: 0,
          pro: 1,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "emailAllowList",
        name: "Email Allow List",
        values: {
          personal: 0,
          pro: 0,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "emailBlockList",
        name: "Email Block List",
        values: {
          personal: 0,
          pro: 0,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "linkExpiry",
        name: "Expiry Link",
        values: {
          personal: 0,
          pro: 1,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "downloadControl",
        name: "Download Control",
        values: {
          personal: 1,
          pro: 1,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "linkRetarget",
        name: "Change link document",
        values: {
          personal: 0,
          pro: 0,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "indexFile",
        name: "Index file download",
        values: {
          personal: 0,
          pro: 0,
          business: 0,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "watermarking",
        name: "Watermarking",
        values: {
          personal: 0,
          pro: 0,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "screenshotProtection",
        name: "Screenshot Protection",
        values: {
          personal: 0,
          pro: 0,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "screenFencing",
        name: "Screen Fencing",
        values: {
          personal: 0,
          pro: 0,
          business: 0,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "oneClickNda",
        name: "One-click agreements",
        values: {
          personal: 0,
          pro: 0,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "collect",
        name: "Collect files from anyone",
        values: {
          personal: 0,
          pro: 0,
          business: 0,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "viewerManagedUploads",
        name: "Viewer-managed uploads",
        values: {
          personal: 0,
          pro: 0,
          business: 0,
          businessPlus: 0,
          advanced: 1,
        },
      },
      {
        key: "documentTextSearch",
        name: "In Document Text Search",
        values: {
          personal: 0,
          pro: 1,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "linkNotify",
        name: "Notifications",
        values: {
          personal: 0,
          pro: 1,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "emailInvites",
        name: "Email link invitations",
        values: {
          personal: 0,
          pro: 0,
          business: 0,
          businessPlus: 0,
          advanced: 1,
        },
      },
      {
        key: "emailInviteTemplates",
        name: "Email invitation templates & defaults",
        values: {
          personal: 0,
          pro: 0,
          business: 0,
          businessPlus: 0,
          advanced: 1,
        },
      },
      {
        key: "emailInviteCampaigns",
        name: "Scheduled email invitation campaigns",
        values: {
          personal: 0,
          pro: 0,
          business: 0,
          businessPlus: 0,
          advanced: 1,
        },
      },
    ],
  },
  {
    title: "Customization",
    features: [
      {
        key: "customFields",
        name: "Custom Fields",
        values: {
          personal: 1,
          pro: 1,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "linkPresets",
        name: "Link Presets",
        values: {
          personal: 25,
          pro: "Unlimited",
          business: "Unlimited",
          businessPlus: "Unlimited",
          advanced: "Unlimited",
        },
      },
      {
        key: "watermarkPresets",
        name: "Watermark Presets",
        values: {
          personal: "Unlimited",
          pro: "Unlimited",
          business: "Unlimited",
          businessPlus: "Unlimited",
          advanced: "Unlimited",
        },
      },
      {
        key: "whiteLabeling",
        name: "Full White-Labeling",
        contactUs: true,
        values: {
          personal: "ENTERPRISE",
          pro: "ENTERPRISE",
          business: "ENTERPRISE",
          businessPlus: "ENTERPRISE",
          advanced: "ENTERPRISE",
        },
      },
      {
        key: "sso",
        name: "Single Sign-On (SSO)",
        contactUs: true,
        values: {
          personal: "ENTERPRISE",
          pro: "ENTERPRISE",
          business: "ENTERPRISE",
          businessPlus: "ENTERPRISE",
          advanced: "ENTERPRISE",
        },
      },
    ],
  },
  {
    title: "Domain & Tags",
    features: [
      {
        key: "tags",
        name: "Tags",
        values: {
          personal: 25,
          pro: "Unlimited",
          business: "Unlimited",
          businessPlus: "Unlimited",
          advanced: "Unlimited",
        },
      },
      {
        key: "linkSlug",
        name: "Custom link slugs",
        values: {
          personal: 0,
          pro: 1,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "docLinkDomain",
        name: "Domain for Documents",
        values: {
          personal: 0,
          pro: 1,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "roomLinkDomain",
        name: "Domain for Datarooms",
        values: {
          personal: 0,
          pro: 0,
          business: 0,
          businessPlus: 1,
          advanced: 1,
        },
      },
    ],
  },
  {
    title: "SEO & Meta Tags",
    features: [
      {
        key: "metaTitle",
        name: "Custom Meta Title",
        values: {
          personal: 0,
          pro: 1,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "metaDescription",
        name: "Custom Meta Description",
        values: {
          personal: 0,
          pro: 1,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "metaImage",
        name: "Custom Meta Image",
        values: {
          personal: 0,
          pro: 1,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "metaFavicon",
        name: "Custom Meta Favicon",
        values: {
          personal: 0,
          pro: 1,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
    ],
  },
  {
    title: "Analytics & History",
    features: [
      {
        key: "analyticsRetention",
        name: "Analytics Retention",
        values: {
          personal: "1 Year",
          pro: "2 Years",
          business: "2 Years",
          businessPlus: "3 Years",
          advanced: "5 Years",
        },
      },
      {
        key: "unlimitedViewHistory",
        name: "Unlimited View History",
        values: {
          personal: 1000,
          pro: "Unlimited",
          business: "Unlimited",
          businessPlus: "Unlimited",
          advanced: "Unlimited",
        },
      },
      {
        key: "excludeInternalVisits",
        name: "Exclude Internal Visits",
        values: {
          personal: 1,
          pro: 1,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "viewerLocation",
        name: "Viewer Location",
        values: {
          personal: 0,
          pro: 1,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "dataroomAnalytics",
        name: "Dataroom Analytics",
        values: {
          personal: 0,
          pro: 0,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "dataroomViewerLog",
        name: "Dataroom Viewer Log",
        values: {
          personal: 0,
          pro: 0,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "fullAuditLogs",
        name: "Dataroom Full Logs",
        values: {
          personal: 0,
          pro: 0,
          business: 0,
          businessPlus: 0,
          advanced: 1,
        },
      },
    ],
  },
  {
    title: "Dataroom & Group Management",
    features: [
      {
        key: "dataroomGroups",
        name: "Dataroom Groups",
        values: {
          personal: 0,
          pro: 0,
          business: 0,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "groupLinks",
        name: "Group Links",
        values: {
          personal: 0,
          pro: 0,
          business: 0,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "granularPermissions",
        name: "Auto Granular Permissions",
        values: {
          personal: 0,
          pro: 0,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "globalPermissions",
        name: "Group Global Permissions",
        values: {
          personal: 0,
          pro: 0,
          business: 0,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "dualView",
        name: "Dual View Option",
        values: {
          personal: 0,
          pro: 0,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "qa",
        name: "Q&A",
        values: {
          personal: 0,
          pro: 0,
          business: 0,
          businessPlus: 0,
          advanced: 1,
        },
      },
      {
        key: "tasks",
        name: "Tasks",
        values: {
          personal: 0,
          pro: 0,
          business: 0,
          businessPlus: 0,
          advanced: 1,
        },
      },
      {
        key: "duplicateDataroom",
        name: "Duplicate Dataroom",
        values: {
          personal: 0,
          pro: 0,
          business: 0,
          businessPlus: 0,
          advanced: 1,
        },
      },
      {
        key: "groupAnalytics",
        name: "Group Analytics",
        values: {
          personal: 0,
          pro: 0,
          business: 0,
          businessPlus: 1,
          advanced: 1,
        },
      },
    ],
  },
  {
    title: "Media Player Controls",
    features: [
      {
        key: "pauseWhenMuted",
        name: "Pause When Muted",
        values: {
          personal: 0,
          pro: 1,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "disableSpeedChange",
        name: "Disable Speed Change",
        values: {
          personal: 0,
          pro: 1,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "disableFastForward",
        name: "Disable Fast Forward",
        values: {
          personal: 0,
          pro: 1,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
    ],
  },
  {
    title: "Integrations",
    features: [
      {
        key: "integrations",
        name: "APIs + Webhooks",
        values: {
          personal: 0,
          pro: 0,
          business: 0,
          businessPlus: 1,
          advanced: 1,
        },
      },
    ],
  },
  {
    title: "Support",
    features: [
      {
        key: "emailSupport",
        name: "Email Support",
        values: {
          personal: 1,
          pro: 1,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "onboardingTour",
        name: "1:1 Onboarding Tour",
        values: {
          personal: 1,
          pro: 1,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "support48h",
        name: "48h Support",
        values: {
          personal: 1,
          pro: 1,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "support24h",
        name: "24h Support",
        values: {
          personal: 0,
          pro: 0,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "migrationSupport",
        name: "Migration Support",
        values: {
          personal: 0,
          pro: 0,
          business: 1,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "virtualSupport",
        name: "Virtual Support",
        values: {
          personal: 0,
          pro: 0,
          business: 0,
          businessPlus: 1,
          advanced: 1,
        },
      },
      {
        key: "featureRequestSupport",
        name: "Feature Request Support",
        values: {
          personal: 0,
          pro: 0,
          business: 0,
          businessPlus: 1,
          advanced: 1,
        },
      },
    ],
  },
];
export const RECOMMENDED_COMPARISON_PLAN: PlanKey = "businessPlus";

const FILE_SUPPORT_TOOLTIPS: Record<string, string> = {
  notionSync:
    "Share Notion links that stay in sync; share and view Notion pages (notion.so, notion.site, and custom domains) with full content support. Everyone sees the latest.",
  fileTypePdf: ".pdf",
  fileTypeDocx:
    ".doc, .docx, .odt, .rtf, .txt, .html, .xhtml, .pages, .wpd, .xml, .idml, .indd",
  fileTypeSheet: ".xls, .xlsx, .csv, .tsv, .ods, .xlsm, .numbers",
  fileTypeSlide: ".ppt, .pptx, .odp, .key, .otp",
  fileTypeCad: ".dwg, .dxf, .obj, .stl",
  fileTypeImage:
    ".png, .jpg, .jpeg, .bmp, .gif, .webp, .heic, .heif, .tiff, .svg, .psd, .eps, .dng, .cr2, .nef, .arw, .ai, .ps",
  fileTypeArchive: ".zip, .7z, .rar, .tar, .gz, .bz2, .zipx",
  fileTypeAudio:
    ".aiff, .flac, .m4a, .mp3, .ogg, .wav, .wma, .aac, .amr, .au, .ra",
  fileTypeVideo:
    ".mp4, .mov, .avi, .webm, .ogg, .3gp, .3gpp2, .asf, .dv, .ts, .m4v, .mkv, .mpg, .rm, .vob, .wmv, .flv, .swf",
  fileTypeMap: ".kml, .kmz - download only",
  fileTypeEmail: ".msg - download only",
};

const SEO_META_TOOLTIPS: Record<string, string> = {
  metaTitle:
    "Customize the Open Graph title (og:title) for your shared links. This title appears in link previews on social media, messaging apps, and search engine results. Available on Pro and higher.",
  metaDescription:
    "Customize the Open Graph description (og:description) for your shared links. This description appears below the title in link previews, providing context about the shared content. Available on Pro and higher.",
  metaImage:
    "Customize the Open Graph image (og:image) for your shared links. This image appears as the preview thumbnail when links are shared on social media, messaging apps, and other platforms. Available on Pro and higher.",
  metaFavicon:
    "Customize the favicon (site icon) for your shared links. The favicon appears in browser tabs, bookmarks, and browser history, providing brand consistency across all link views. Available on Pro and higher.",
};

const CUSTOMIZATION_TOOLTIPS: Record<string, string> = {
  customFields:
    "Add custom form fields (text, number, phone, URL, checkbox, select) that viewers must fill out before accessing the content. Supports up to 3 custom fields per link. Available on all plans.",
  linkPresets:
    "Save and reuse link configurations with security settings, watermarks, and custom fields. Personal includes 25 presets; Pro and higher are Unlimited.",
  watermarkPresets:
    "Save watermark configurations (text, position, color, opacity, tiling) for reuse across multiple links. Streamlines watermark setup.",
  whiteLabeling:
    "Complete white-label solution that allows full customization of your platform. For enterprise customers only - contact support@hvelv.io.",
  sso: "Enterprise authentication solution that allows users to sign in using their organization's identity provider (SAML, OAuth, etc.). For enterprise customers only - contact support@hvelv.io.",
};

const LINK_SECURITY_TOOLTIPS: Record<string, string> = {
  screenFencing:
    "Cover documents with a veil that reveals only a full-width reading band at the cursor, so screenshots and recordings capture far less.",
  linkPassword:
    "Requires viewers to enter a password before accessing the shared link. Passwords are encrypted for security.",
  emailProtected:
    "Requires viewers to provide their email address before accessing the link. Enables tracking and notifications.",
  emailOtp:
    "Sends a one-time password (OTP) code to the viewer's email for additional security verification before access.",
  emailAllowList:
    "Restricts access to only specific email addresses or domains. Only emails in the allow list can view the content.",
  emailBlockList:
    "Blocks specific email addresses or domains from accessing the link, even if they have the link URL.",
  linkExpiry:
    "Automatically expires the link at a specified date and time. After expiration, the link becomes inaccessible.",
  downloadControl:
    "Controls whether viewers can download documents from the shared link. Can be enabled or disabled per link.",
  linkRetarget:
    "Point an existing link to a different document while keeping the same URL and access settings. Available on Business and higher.",
  indexFile: "Let viewers download a dataroom index as Excel, CSV, or JSON.",
  collect:
    "Collect files via share links and dataroom viewer uploads so visitors can send documents into your workspace. Available on Business + and Advanced.",
  viewerManagedUploads:
    "Let viewers replace files, upload new versions, and delete content they submitted. Available on Advanced only.",
  oneClickNda:
    "Require clickwrap acceptance of an agreement before viewers can open shared content.",
  screenshotProtection:
    "Prevents screenshots using multiple protection layers: disables keyboard shortcuts (Print Screen, Cmd+Shift+3/4/5), blocks right-click, disables text selection, and detects developer tools. Available on Business, Business +, and Advanced.",
  documentTextSearch:
    "Enable search functionality within shared links, allowing viewers to search for text within PDF documents. Viewers can use the search feature to find specific content within the document while viewing.",
  watermarking:
    "Overlay customizable text watermarks on documents (position, rotation, opacity, and tiling) to deter unauthorized sharing and identify each viewer.",
  linkNotify:
    "Get notified when links are viewed or activity happens on your shared content.",
  emailInvites:
    "Invite recipients by email to open a share link without copying the URL yourself. Available on Advanced only.",
  emailInviteTemplates:
    "Save invitation email templates and defaults so outreach stays consistent across shares. Available on Advanced only.",
  emailInviteCampaigns:
    "Schedule invitation email campaigns to send at a chosen time. Available on Advanced only.",
};

const USER_BILLING_TOOLTIPS: Record<string, string> = {
  userSeats:
    "Number of users included in your plan who can access your account.",
  extraUsers:
    "Add as many extra users as you need beyond what's included in your plan. Extra users are billed separately.",
  organizations:
    "Create as many organizations as you need. Each one has its own plan and billing.",
  visitors:
    "No cap on how many unique visitors can open your shared links. Available on all plans.",
  passkeyLogin:
    "Sign in with a passkey (biometric or device credential) instead of only a password. Available on all plans.",
  supportedLanguages:
    "Use the Hvelv app in 25+ supported languages. Available on all plans.",
};

const DOMAIN_TAGS_TOOLTIPS: Record<string, string> = {
  tags: "Categorize and organize your links with custom tags for easier management and filtering. Personal includes 25 tags; Pro and higher are unlimited.",
  docLinkDomain:
    "Assign a custom domain for document share links instead of the default Hvelv domain. Available on Pro and higher.",
  roomLinkDomain:
    "Assign a custom domain for dataroom share links instead of the default Hvelv domain. Available on Business + and Advanced.",
  linkSlug:
    "Customize the URL slug for share links (for example /s/your-deal-name) instead of a random ID. Available on Pro and higher.",
};
const MEDIA_PLAYER_TOOLTIPS: Record<string, string> = {
  pauseWhenMuted:
    "Automatically pauses video playback when the viewer mutes the audio, ensuring content is consumed intentionally.",
  disableSpeedChange:
    "Prevents viewers from changing the playback speed of videos, ensuring content is consumed at the intended pace.",
  disableFastForward:
    "Prevents viewers from fast-forwarding through videos, ensuring they watch the entire content.",
};

const ANALYTICS_HISTORY_TOOLTIPS: Record<string, string> = {
  analyticsRetention:
    "Duration for which your link and viewer analytics data is stored and accessible. After this period, historical analytics data is archived.",
  unlimitedViewHistory:
    "Access to a comprehensive history of all views and interactions on your links, without limits on the number of entries. Track every viewer visit with detailed information.",
  viewerLocation:
    "Track the geographical location of your viewers to understand your audience distribution. Uses IP-based geolocation to identify viewer locations.",
  excludeInternalVisits:
    "Filter out views from your team members or internal IP addresses to get more accurate external viewer analytics. Internal visits are identified by active sessions or organization membership.",
  dataroomAnalytics:
    "Detailed analytics for your datarooms, including engagement, document views, viewer activity, and visit patterns. Available on Business and higher.",
  dataroomViewerLog:
    "See who visited what and when in your datarooms. Tracks viewer access, document views, and visit activity. Available on Business and higher.",
  fullAuditLogs:
    "Comprehensive audit logs across dataroom activity for compliance and security (beyond visitor views), covering admin actions and events. Available on Advanced only.",
};

const STORAGE_STRUCTURE_TOOLTIPS: Record<string, string> = {
  autoUnzip:
    "Upload a ZIP archive and expand it into your workspace in one step.",
  storageRegions:
    "Choose where your files are stored by selecting a data region. Available on all plans.",
  personalStorage:
    "Private per-member workspaces for drafts and personal documents, separate from the shared library. Included on Business+ and Advanced.",
  datarooms:
    "Number of virtual data rooms you can create to organize and share sensitive documents securely. Datarooms provide controlled access and advanced security features for confidential content.",
  links:
    "Create shareable links to send documents and content to viewers with customizable access and security settings. Unlimited on every plan.",
  documents:
    "Document storage limit for your plan. Personal and Pro use an account-wide document cap; Business, Business +, and Advanced apply the limit per dataroom (the internal library and personal space are unlimited on those plans). Documents can be PDFs, spreadsheets, presentations, images, videos, and other supported file types. If you reach this limit, contact support@hvelv.io.",
  folders:
    "Maximum number of folders you can create to organize documents. Personal includes 50 folders; Pro and higher allow unlimited folders. If you need more, contact support@hvelv.io.",
  uploadSize:
    "Maximum file size allowed for a single document upload. This limit applies to individual files, not the total storage across all documents. If you need larger file sizes, contact support@hvelv.io.",
  bulkUpload:
    "Upload multiple files and folders at once instead of uploading them one by one. Select multiple files and folders from your device and upload them simultaneously, preserving folder structure and saving time when working with many documents.",
  documentSearch:
    "On Pro and larger plans, search for text within PDF documents to quickly find specific information, keywords, or phrases in your uploaded files.",
  trashRecovery:
    "Ability to manage and restore deleted documents from a trash bin. Trashed documents can be restored to their original location or permanently deleted. Available on Pro and higher.",
  versions:
    "Number of document versions kept per file. Upload new versions while retaining history. Personal: 5, Pro: 25, Business: 50, Business + and Advanced: unlimited.",
  versionRestore:
    "Restore an earlier version as the primary file without deleting history. Available on Business and higher.",
};

const DATAROOM_GROUP_TOOLTIPS: Record<string, string> = {
  dataroomGroups:
    "Organize people into dataroom groups to manage access and permissions collectively. Available on Business + and Advanced.",
  groupLinks:
    "Create links tied to dataroom groups for group-based access control. Available on Business + and Advanced.",
  globalPermissions:
    "One set of view and download permissions at the group level that applies as the default to all links in that group. Available on Business + and Advanced.",
  groupAnalytics:
    "Analytics and insights for dataroom groups, including engagement, document views, and activity patterns. Available on Business + and Advanced.",
  qa: "Enable a Q&A module in your datarooms so viewers can ask questions and receive answers during due diligence. Available on Advanced only.",
  tasks:
    "Assign and track tasks inside datarooms to coordinate due diligence work across teams and groups. Available on Advanced only.",
  dualView:
    "Let viewers toggle between table and grid view when browsing dataroom content. Available on Business and higher.",
  duplicateDataroom:
    "Copy an existing dataroom (including structure, documents, folders, and settings) to spin up similar rooms faster. Available on Advanced only.",
  granularPermissions:
    "Set per-file and per-folder view and download access manually, and automatically apply permissions to newly added files. Available on Business and higher.",
};

const INTEGRATIONS_TOOLTIPS: Record<string, string> = {
  integrations:
    "Programmatic access via REST APIs and real-time event notifications through webhooks. Automate workflows and sync with your stack. Available on Business + and Advanced.",
};

const SUPPORT_TOOLTIPS: Record<string, string> = {
  emailSupport: "Access to support via email for any questions or issues.",
  support48h: "Guaranteed response time for support inquiries within 48 hours.",
  support24h: "Guaranteed response time for support inquiries within 24 hours.",
  virtualSupport: "Access to virtual support sessions or consultations.",
  migrationSupport:
    "Assistance with migrating your existing documents and data to Hvelv.",
  onboardingTour:
    "A personalized one-on-one tour to help you get started and make the most of Hvelv's features.",
  featureRequestSupport:
    "Priority consideration and direct communication channel for feature requests. Your suggestions and requirements are given priority in our product development roadmap. Contact support@hvelv.io.",
};

export const FEATURE_TOOLTIPS: Record<string, string> = {
  ...FILE_SUPPORT_TOOLTIPS,
  ...USER_BILLING_TOOLTIPS,
  ...LINK_SECURITY_TOOLTIPS,
  ...CUSTOMIZATION_TOOLTIPS,
  ...SEO_META_TOOLTIPS,
  ...DOMAIN_TAGS_TOOLTIPS,
  ...MEDIA_PLAYER_TOOLTIPS,
  ...ANALYTICS_HISTORY_TOOLTIPS,
  ...STORAGE_STRUCTURE_TOOLTIPS,
  ...INTEGRATIONS_TOOLTIPS,
  ...SUPPORT_TOOLTIPS,
  ...DATAROOM_GROUP_TOOLTIPS,
};
