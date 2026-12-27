import type { OperationListItem, OperationResult } from "./operation.js";

export type BrandKit = OperationResult<"getBrandKit">;
export type CollectVisit =
  OperationResult<"listCollectVisits">["visits"][number];
export type Dataroom = OperationResult<"getDataroom">;
export type DataroomVisit = OperationListItem<"listDataroomVisits">;
export type Document = OperationResult<"getDocument">;
export type DocumentVisit = OperationListItem<"listDocumentVisits">;
export type Folder = OperationResult<"getFolder">;
export type Group = OperationResult<"getGroup">;
export type Link = OperationResult<"getLink">;
export type LinkPermission = OperationResult<"getLinkPermissions">[number];
export type LinkPreset = OperationResult<"getLinkPreset">;
export type LinkVisit = OperationListItem<"listLinkVisits">;
export type Organization = OperationResult<"getCurrentOrganization">;
export type Tag = OperationResult<"getTag">;
export type Viewer = OperationResult<"getViewer">;
export type Webhook = OperationResult<"getWebhook">;
export type WebhookDelivery = OperationListItem<"listWebhookDeliveries">;
