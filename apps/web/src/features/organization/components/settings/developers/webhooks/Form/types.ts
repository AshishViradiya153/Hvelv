export type WebhookHeaderRow = {
  name: string;
  value: string;
  stored?: boolean | undefined;
  clientKey?: string | undefined;
};

export type WebhookValues = {
  targetUrl: string;
  description?: string | undefined;
  secret: string;
  customHeaders: WebhookHeaderRow[];
  operations: Array<{
    object: string | null;
    action: string;
    clientKey?: string | undefined;
  }>;
};

export type SubmitPayload = {
  targetUrl: string;
  description?: string | null | undefined;
  secret: string;
  customHeaders?: Record<string, string | null> | undefined;
  operations: string[];
};

export type WebhookInitialValues = Partial<
  Pick<WebhookValues, "targetUrl" | "description" | "secret">
> & {
  operations?: string[] | undefined;
  hasSecret?: boolean | undefined;
  customHeaderNames?: string[] | undefined;
  consecutiveFailures?: number | undefined;
  disabledAt?: string | null | undefined;
};

export type {
  WebhookOperation,
  WebhookOperationAction,
} from "@/features/organization/components/settings/developers/SettingsDatabaseEventsForm";
