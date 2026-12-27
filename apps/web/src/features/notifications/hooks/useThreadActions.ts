"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useLingui } from "@lingui/react/macro";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";

import {
  deleteAllNotifications,
  deleteNotifications,
  markAllNotificationsRead,
  markAllNotificationsSeen,
  markNotificationsRead,
  markNotificationsUnread,
  markNotificationThreadRead,
  markThreadAsUnread,
} from "@/lib/actions/notifications";
import { readActionError } from "@/lib/api/clientErrors";
import { mutationKeys } from "@/lib/query/mutations";

import { threadKeyOf, type Notification } from "./useNotifications";

/** Surface action failures as a toast and a rejected promise. */
function checkOutcome<
  T extends { success?: boolean | undefined; error?: string | undefined },
>(outcome: T): T {
  const failure = readActionError(outcome);
  if (failure) {
    toast.error(failure.message);
    throw new Error(failure.message);
  }
  return outcome;
}

interface ThreadActionsOptions {
  organizationId?: string | null | undefined;
  onDone: () => void;
}

export function useThreadActions({
  organizationId,
  onDone,
}: ThreadActionsOptions) {
  const router = useRouter();
  const { t } = useLingui();

  const deleteRowsMutation = useMutation({
    mutationKey: mutationKeys.notifications(
      organizationId ?? "",
      "thread-delete-rows",
    ),
    mutationFn: (rows: Notification[]) =>
      deleteNotifications({
        organizationId: organizationId ?? "",
        ids: rows.map((row) => row.id),
      }).then(checkOutcome),
    onSuccess: onDone,
  });
  const markReadMutation = useMutation({
    mutationKey: mutationKeys.notifications(
      organizationId ?? "",
      "thread-mark-read",
    ),
    mutationFn: (ids: string[]) =>
      markNotificationsRead({ organizationId: organizationId ?? "", ids }).then(
        checkOutcome,
      ),
    onSuccess: onDone,
  });
  const markThreadReadMutation = useMutation({
    mutationKey: mutationKeys.notifications(
      organizationId ?? "",
      "thread-mark-thread-read",
    ),
    mutationFn: (subscriptionKey: string) =>
      markNotificationThreadRead({
        organizationId: organizationId ?? "",
        subscriptionKey,
      }).then(checkOutcome),
    onSuccess: onDone,
  });
  const markThreadUnreadMutation = useMutation({
    mutationKey: mutationKeys.notifications(
      organizationId ?? "",
      "thread-mark-thread-unread",
    ),
    mutationFn: (subscriptionKey: string) =>
      markThreadAsUnread({
        organizationId: organizationId ?? "",
        subscriptionKey,
      }).then(checkOutcome),
    onSuccess: onDone,
  });
  const markUnreadMutation = useMutation({
    mutationKey: mutationKeys.notifications(
      organizationId ?? "",
      "thread-mark-unread",
    ),
    mutationFn: (row: Notification) =>
      markNotificationsUnread({
        organizationId: organizationId ?? "",
        ids: [row.id],
      }).then(checkOutcome),
    onSuccess: onDone,
  });
  const deleteAllMutation = useMutation({
    mutationKey: mutationKeys.notifications(organizationId ?? "", "delete-all"),
    mutationFn: (categories?: string[]) =>
      deleteAllNotifications({
        organizationId: organizationId ?? "",
        categories,
      }).then(checkOutcome),
    onSuccess: onDone,
  });
  const markAllReadMutation = useMutation({
    mutationKey: mutationKeys.notifications(
      organizationId ?? "",
      "mark-all-read",
    ),
    mutationFn: (categories?: string[]) =>
      markAllNotificationsRead({
        organizationId: organizationId ?? "",
        categories,
      }).then(checkOutcome),
    onSuccess: onDone,
  });
  const markAllSeenMutation = useMutation({
    mutationKey: mutationKeys.notifications(
      organizationId ?? "",
      "mark-all-seen",
    ),
    mutationFn: (categories?: string[]) =>
      markAllNotificationsSeen({
        organizationId: organizationId ?? "",
        categories,
      }).then(checkOutcome),
    onSuccess: onDone,
  });

  const { mutate: deleteRowsMutate } = deleteRowsMutation;
  const { mutate: markReadMutate } = markReadMutation;
  const { mutate: markThreadReadMutate } = markThreadReadMutation;
  const { mutate: markThreadUnreadMutate } = markThreadUnreadMutation;
  const { mutate: markUnreadMutate } = markUnreadMutation;
  const { mutate: deleteAllMutate } = deleteAllMutation;
  const { mutate: markAllReadMutate } = markAllReadMutation;
  const { mutate: markAllSeenMutate } = markAllSeenMutation;

  const openRow = React.useCallback(
    (row: Notification, hrefOverride?: string | undefined) => {
      if (row.readAt === null && organizationId) {
        const threadKey = threadKeyOf(row);
        const done = threadKey
          ? markNotificationThreadRead({
              organizationId,
              subscriptionKey: threadKey,
            })
          : markNotificationsRead({ organizationId, ids: [row.id] });
        void done.then(
          (outcome) => {
            const failure = readActionError(outcome);
            if (failure) toast.error(failure.message);
            onDone();
          },
          () => {
            toast.error(t`Couldn't mark this notification as read. Try again.`);
            onDone();
          },
        );
      }
      const href = hrefOverride ?? row.deepLink;
      if (href) router.push(href);
    },
    [organizationId, onDone, router, t],
  );

  const removeRow = React.useCallback(
    (row: Notification) => {
      if (organizationId) deleteRowsMutate([row]);
    },
    [deleteRowsMutate, organizationId],
  );

  /** Marks read without opening the row. */
  const markRead = React.useCallback(
    (row: Notification) => {
      if (!organizationId) return;
      const threadKey = threadKeyOf(row);
      if (threadKey) {
        markThreadReadMutate(threadKey);
      } else {
        markReadMutate([row.id]);
      }
    },
    [markReadMutate, markThreadReadMutate, organizationId],
  );

  const markUnread = React.useCallback(
    (row: Notification) => {
      if (!organizationId) return;
      const threadKey = threadKeyOf(row);
      if (threadKey) {
        markThreadUnreadMutate(threadKey);
      } else {
        markUnreadMutate(row);
      }
    },
    [markThreadUnreadMutate, markUnreadMutate, organizationId],
  );

  const deleteAll = React.useCallback(
    (categories?: string[]) => {
      if (organizationId) deleteAllMutate(categories);
    },
    [deleteAllMutate, organizationId],
  );

  const markAllRead = React.useCallback(
    (categories?: string[]) => {
      if (organizationId) markAllReadMutate(categories);
    },
    [markAllReadMutate, organizationId],
  );
  const markAllFeedSeen = React.useCallback(
    (categories?: string[]) => {
      if (organizationId) markAllSeenMutate(categories);
    },
    [markAllSeenMutate, organizationId],
  );

  return {
    openRow,
    removeRow,
    markRead,
    markUnread,
    deleteAll,
    markAllRead,
    markAllFeedSeen,
    isBulkPending:
      deleteAllMutation.isPending ||
      markAllReadMutation.isPending ||
      markAllSeenMutation.isPending,
  };
}
