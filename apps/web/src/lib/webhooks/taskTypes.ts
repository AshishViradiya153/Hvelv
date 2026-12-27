/** `webhook-call` payload kept here so community emit paths can trigger the Enterprise delivery worker. */
export type WebhookCallTaskPayload = {
  organizationId: string;
  webhookId: string;
  deliveryId: string;
  eventId: string;
  eventName: string;
  eventDateIso: string;
  record: Record<string, unknown>;
  workspace?: { slug: string; name: string } | undefined;
  userId?: string | undefined;
  updatedFields?: string[] | undefined;
};
