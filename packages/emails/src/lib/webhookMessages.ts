import { msg } from "@lingui/core/macro";

export const webhookMsgs = {
  subjectEndpointDisabled: msg`Webhook endpoint paused on Hvelv`,
  endpointDisabledPreview: msg`A webhook endpoint stopped delivering`,
  endpointDisabledHeadline: msg`Webhook endpoint paused`,
  endpointDisabledBody: msg`Every delivery to {targetUrl} has failed for 5 days ({failureCount} in a row), so Hvelv paused this endpoint. Events that happen while it is paused are not delivered; failed deliveries can be retried from the dashboard for 90 days.`,
  endpointDisabledLastError: msg`Last error: {error}`,
  endpointDisabledCta: msg`Review endpoint`,
  endpointDisabledHint: msg`Saving the endpoint (even unchanged) re-enables delivery.`,
};
