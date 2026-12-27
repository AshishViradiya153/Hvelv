import { msg } from "@lingui/core/macro";

import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import type { AuditLogEntry } from "./auditDto";
import { isRoomViewedAction } from "./auditLogTypes";
import { metaString } from "./auditMeta";

export { isRoomViewedAction };

export interface ViewedDevice {
  device: string;
  browser: string;
  os: string;
  country?: string | undefined;
  city?: string | undefined;
}

export function viewedDeviceFromLog(
  log: AuditLogEntry,
  translate: MsgTr,
): ViewedDevice | null {
  if (!isRoomViewedAction(log.action)) return null;

  const device = metaString(log.metadata, "device");
  const os = metaString(log.metadata, "os");
  const city = metaString(log.metadata, "city");
  const country = metaString(log.metadata, "country");
  const browser = metaString(log.metadata, "browser");

  if (!device && !os && !city && !country && !browser) return null;

  const unknownLabel = translate(msg`Unknown`);
  return {
    device: device ?? unknownLabel,
    browser: browser ?? unknownLabel,
    os: os ?? unknownLabel,
    country: country ?? undefined,
    city: city ?? undefined,
  };
}
