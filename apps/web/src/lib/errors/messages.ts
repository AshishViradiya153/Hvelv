import { msg } from "@lingui/core/macro";

export const pleaseCompleteRequired = msg`Please complete this required field.`;
export const pleaseAccept = (field: string) =>
  msg`Please accept ${field} to continue.`;
export const pleaseEnterCode = (digits: number) =>
  msg`Please enter a ${digits}-digit code.`;

export const createFailed = (resource: string) =>
  msg`Failed to create ${resource}.`;
