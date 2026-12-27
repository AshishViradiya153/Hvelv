"use client";

import { memo, useMemo } from "react";
import { Plural, Trans, useLingui } from "@lingui/react/macro";

import { DateDisplay } from "@hvelv/ui/components/dateDisplay";
import { Check, Mail, Trash2 } from "@hvelv/ui/components/icons";

import { type DropdownOption } from "@/components/common/forms/DropdownSelect";
import { RowActionsMenu } from "@/components/common/forms/RowActionsMenu";

import { notificationCopy } from "../copy";
import type { Notification } from "../hooks/useNotifications";
import { kindIcon } from "./kindIcon";
import { RefText } from "./RefText";

interface RowProps {
  row: Notification;
  organizationSlug?: string | null | undefined;
  /** "page" rows sit in the full-width list card and get roomier padding. */
  variant?: "default" | "page" | undefined;
  onOpen: (row: Notification, href?: string | undefined) => void;
  onDelete: (row: Notification) => void;
  onMarkRead: (row: Notification) => void;
  onMarkUnread: (row: Notification) => void;
}

export const Row = memo(function Row({
  row,
  organizationSlug,
  variant = "default",
  onOpen,
  onDelete,
  onMarkRead,
  onMarkUnread,
}: RowProps) {
  const { t, i18n } = useLingui();
  const unread = row.readAt === null;
  const Icon = kindIcon(row.kind);
  const { title, subtext } = notificationCopy(row, i18n);
  const options = useMemo<DropdownOption[]>(() => {
    const items: DropdownOption[] = [
      unread
        ? {
            value: "mark-read",
            label: t`Mark as read`,
            icon: <Check className="h-4 w-4" />,
          }
        : {
            value: "mark-unread",
            label: t`Mark as unread`,
            icon: <Mail className="h-4 w-4" />,
          },
      { type: "separator", id: "row-actions-sep" },
      {
        value: "delete",
        label: t`Delete`,
        icon: <Trash2 className="h-4 w-4" />,
        destructive: true,
      },
    ];
    return items;
  }, [t, unread]);
  return (
    <div className="focus-within:bg-accent hover:bg-accent border-border relative flex items-start gap-1 border-b transition-colors last:border-b-0">
      {/* Stretched title button covers the row; ref anchors and the row
          menu sit above it — no nested interactives, natural tab order. */}
      <div
        className={`flex min-w-0 flex-1 items-start gap-2.5 ${variant === "page" ? "px-3 py-2.5" : "px-2 py-2"}`}
      >
        <span
          aria-hidden
          className="border-border/60 bg-muted/60 text-muted-foreground flex size-6.5 shrink-0 items-center justify-center rounded-lg border transition-colors"
        >
          <Icon className="size-3.5" />
        </span>
        <span className="min-w-0 flex-1">
          <button
            type="button"
            onClick={() => onOpen(row)}
            className="text-foreground focus-visible:ring-primary block cursor-pointer text-left text-sm leading-snug font-medium wrap-break-word after:absolute after:inset-0 after:content-[''] focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset"
          >
            {unread ? (
              <span className="sr-only">
                <Trans>Unread: </Trans>
              </span>
            ) : null}
            {title}
            {row.count > 1 ? (
              <span className="text-muted-foreground font-normal">
                <span aria-hidden>{" · "}</span>
                <Plural value={row.count} one="# event" other="# events" />
              </span>
            ) : null}
          </button>
          <span className="text-muted-foreground mt-0.5 block truncate text-xs">
            {unread ? (
              <span
                aria-hidden
                className="bg-primary mr-1.5 inline-block size-1.5 rounded-full align-middle"
              />
            ) : null}
            {subtext ? (
              <>
                <RefText
                  text={subtext}
                  organizationSlug={organizationSlug}
                  onOpen={(href) => onOpen(row, href)}
                />
                <span aria-hidden>{" · "}</span>
              </>
            ) : null}
            <DateDisplay date={row.createdAt} relative />
          </span>
        </span>
      </div>
      <RowActionsMenu
        triggerClassName="relative z-10 h-7 w-7 shrink-0 border-0 p-0 shadow-none data-[state=open]:bg-accent data-[state=open]:text-accent-foreground m-auto mx-2"
        options={options}
        onAction={(action) => {
          if (!action) return;
          switch (action) {
            case "mark-read":
              onMarkRead(row);
              break;
            case "mark-unread":
              onMarkUnread(row);
              break;
            case "delete":
              onDelete(row);
              break;
            default:
              break;
          }
        }}
      />
    </div>
  );
});
