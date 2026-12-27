import { msg } from "@lingui/core/macro";

import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import type { LinkedRoomsMessage } from "@/features/content";

export function linkedRoomsMessage(
  datarooms: Array<{ id: string; name: string }>,
  tr: MsgTr,
): LinkedRoomsMessage | null {
  if (datarooms.length === 0) return null;
  return {
    title: tr(msg`Cannot delete document from dataroom`),
    description:
      datarooms.length > 1
        ? tr(
            msg`This document belongs to datarooms. Please delete it from the datarooms first.`,
          )
        : tr(
            msg`This document belongs to dataroom. Please delete it from the dataroom first.`,
          ),
    datarooms,
  };
}
