"use client";

import * as React from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import type { NotificationKind } from "@hvelv/db/enums";
import { Button } from "@hvelv/ui/components/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@hvelv/ui/components/collapsible";
import {
  AlertCircle,
  BellBold,
  ChevronDown,
  ChevronRight,
  MailBold,
  Settings,
} from "@hvelv/ui/components/icons";
import { Switch } from "@hvelv/ui/components/switch";
import { cn } from "@hvelv/ui/lib/utils";

import type { NotificationItemCategory } from "@/features/notifications/hooks/useNotifications";
import {
  setAllEmailNotifications,
  setNotificationPreference,
} from "@/lib/actions/notifications";
import { readActionError } from "@/lib/api/clientErrors";
import { invalidateOrgNotifications } from "@/lib/query/invalidation";
import { mutationKeys, optimisticMutationOptions } from "@/lib/query/mutations";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";

import {
  CATEGORY_ORDER,
  categoryLabel,
  kindLabel,
  kindLabelText,
} from "../../categories";
import { defaultEmailForKind, hasEmailChannel } from "../../emailKinds";
import {
  usePreferences,
  type Preference,
  type Preferences,
} from "../../hooks/usePreferences";
import { EmptyState } from "../EmptyState";

/** Kinds whose in-app delivery is always on (account-security signals). */
const LOCKED_INAPP_KINDS: ReadonlySet<string> = new Set(["SECURITY_ALERT"]);

type KindPrefInput = {
  kind: NotificationKind;
  channel: "inApp" | "email";
  value: boolean;
};

type PreferenceGroup = {
  category: NotificationItemCategory;
  items: Preference[];
};

type OrderedPreferenceGroup = PreferenceGroup & { readonly order: number };

/** Two column stacks with roughly equal toggle counts, ordered within each. */
function splitColumns(
  groups: readonly PreferenceGroup[],
): readonly [
  readonly OrderedPreferenceGroup[],
  readonly OrderedPreferenceGroup[],
] {
  const ordered = groups.map((group, order) => ({ ...group, order }));
  const left: OrderedPreferenceGroup[] = [];
  const right: OrderedPreferenceGroup[] = [];
  let leftRows = 0;
  let rightRows = 0;
  for (const group of [...ordered].sort(
    (a, b) => b.items.length - a.items.length,
  )) {
    if (leftRows <= rightRows) {
      left.push(group);
      leftRows += group.items.length;
    } else {
      right.push(group);
      rightRows += group.items.length;
    }
  }
  return [
    left.sort((a, b) => a.order - b.order),
    right.sort((a, b) => a.order - b.order),
  ];
}

function PreferencesRowsSkeleton() {
  const { t } = useLingui();
  return (
    <div
      className="grid grid-cols-1 gap-3 @min-[42rem]:grid-cols-2"
      aria-busy="true"
    >
      {CATEGORY_ORDER.slice(0, 4).map((category) => (
        <div
          key={category}
          className="border-border flex items-center justify-between gap-3 rounded-lg border px-3 py-3"
        >
          <span className="min-w-0 truncate text-sm font-medium">
            {categoryLabel(category)}
          </span>
          <div className="flex gap-3">
            <Switch
              size="lg"
              disabled
              aria-busy
              aria-label={t`Email notifications`}
            />
            <Switch
              size="lg"
              disabled
              aria-busy
              aria-label={t`In-app notifications`}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

function ensureSuccess<
  T extends { success?: boolean | undefined; error?: string | undefined },
>(outcome: T): T {
  const failure = readActionError(outcome);
  if (failure) {
    toast.error(failure.message);
    throw new Error(failure.message);
  }
  return outcome;
}

interface PreferencesPanelProps {
  organizationSlug?: string | null | undefined;
  organizationId?: string | null | undefined;
  enabled?: boolean | undefined;
}

/** Self-contained panel shared by the bell and full page. */
export function PreferencesPanel({
  organizationSlug,
  organizationId,
  enabled = true,
}: PreferencesPanelProps) {
  const { t } = useLingui();
  const client = useQueryClient();
  const prefs = usePreferences({
    organizationSlug: organizationSlug ?? undefined,
    organizationId: organizationId ?? undefined,
    enabled,
  });
  // Unresolved identity (skipToken) reads as loading, not empty.
  const resolvedIdentity = useOrgQueryIdentity({
    organizationSlug: organizationSlug ?? undefined,
    organizationId: organizationId ?? undefined,
  });
  const awaitingIdentity =
    enabled &&
    !resolvedIdentity.organizationSlug &&
    !resolvedIdentity.organizationId;

  const grouped = React.useMemo<PreferenceGroup[]>(() => {
    const byCategory = new Map<NotificationItemCategory, Preference[]>();
    for (const item of prefs.items) {
      const category = item.category;
      const list = byCategory.get(category) ?? [];
      list.push(item);
      byCategory.set(category, list);
    }
    const ordered: NotificationItemCategory[] = [
      ...CATEGORY_ORDER,
      ...[...byCategory.keys()].filter(
        (c) => !(CATEGORY_ORDER as readonly string[]).includes(c),
      ),
    ];
    return ordered
      .map((categoryId) => {
        const entries = byCategory.get(categoryId) ?? [];
        return { category: categoryId, items: entries };
      })
      .filter((group) => group.items.length > 0);
  }, [prefs.items]);

  const columns = React.useMemo(() => splitColumns(grouped), [grouped]);
  // Largest section of each column open so both sides show a similar number of rows.
  const defaultOpen = React.useMemo(
    () =>
      columns
        .map(
          (column) =>
            [...column].sort((a, b) => b.items.length - a.items.length)[0]
              ?.category,
        )
        .filter((category): category is NotificationItemCategory =>
          Boolean(category),
        ),
    [columns],
  );
  // Explicit once the user toggles.
  const [openSections, setOpenSections] = React.useState<
    readonly string[] | null
  >(null);
  const open = openSections ?? defaultOpen;
  const openSet = new Set(open);
  const setSectionOpen = React.useCallback(
    (category: string, next: boolean) => {
      setOpenSections((prev) => {
        const base = new Set(prev ?? defaultOpen);
        if (next) base.add(category);
        else base.delete(category);
        return [...base];
      });
    },
    [defaultOpen],
  );

  // Null prefs key (identity unresolved) matches no queries: optimistic write no-ops.
  const prefsKey = prefs.queryKey;
  const prefsFilters = prefsKey
    ? { queryKey: [prefsKey] }
    : { predicate: () => false as const };
  const invalidatePrefs = () => {
    const scope = organizationSlug ?? organizationId ?? null;
    return scope ? invalidateOrgNotifications(scope) : Promise.resolve();
  };

  const setKindPref = useMutation(
    optimisticMutationOptions({
      mutationKey: mutationKeys.notifications(
        organizationSlug ?? organizationId ?? "",
        "set-kind-preference",
      ),
      mutationFn: (input: KindPrefInput) => {
        const base = {
          organizationId: organizationId ?? "",
          kind: input.kind,
        };
        if (input.channel === "inApp") {
          return setNotificationPreference({
            ...base,
            inApp: input.value,
          }).then(ensureSuccess);
        }
        return setNotificationPreference({
          ...base,
          email: input.value,
        }).then(ensureSuccess);
      },
      queryClient: client,
      queryFilters: prefsFilters,
      update: (current, input) => {
        const cur = current as Preferences | undefined;
        if (!cur) return current;
        const existing = cur.preferences.find((p) => p.kind === input.kind);
        return {
          ...cur,
          preferences: [
            ...cur.preferences.filter((p) => p.kind !== input.kind),
            {
              kind: input.kind,
              inApp:
                input.channel === "inApp"
                  ? input.value
                  : (existing?.inApp ?? true),
              email:
                input.channel === "email"
                  ? input.value
                  : (existing?.email ?? defaultEmailForKind(input.kind)),
            },
          ],
        };
      },
      invalidate: invalidatePrefs,
    }),
  );

  const { mutate: setKindPrefMutate } = setKindPref;

  const toggleKindPref = React.useCallback(
    (input: KindPrefInput) => {
      if (!organizationId) return;
      setKindPrefMutate(input);
    },
    [organizationId, setKindPrefMutate],
  );

  const emailItems = prefs.items.filter((item) => hasEmailChannel(item.kind));
  const allEmailOff =
    emailItems.length > 0 && emailItems.every((item) => !item.email);

  const setAllEmail = useMutation(
    optimisticMutationOptions({
      mutationKey: mutationKeys.notifications(
        organizationSlug ?? organizationId ?? "",
        "set-all-email",
      ),
      mutationFn: (enabled: boolean) =>
        setAllEmailNotifications({
          organizationId: organizationId ?? "",
          enabled,
        }).then(ensureSuccess),
      queryClient: client,
      queryFilters: prefsFilters,
      update: (current, enabled) => {
        const cur = current as Preferences | undefined;
        if (!cur) return current;
        const byKind = new Map(cur.preferences.map((p) => [p.kind, p]));
        for (const { kind } of cur.kinds) {
          if (!hasEmailChannel(kind)) continue;
          const existing = byKind.get(kind);
          byKind.set(kind, {
            kind,
            inApp: existing?.inApp ?? true,
            email: enabled,
          });
        }
        return { ...cur, preferences: [...byKind.values()] };
      },
      invalidate: invalidatePrefs,
    }),
  );

  const { mutate: setAllEmailMutate } = setAllEmail;

  const toggleAllEmail = React.useCallback(
    (enabled: boolean) => {
      if (!organizationId) return;
      setAllEmailMutate(enabled);
    },
    [organizationId, setAllEmailMutate],
  );

  const isLoading = awaitingIdentity || (prefs.isPending && prefs.isFetching);

  if (!isLoading && prefs.error && grouped.length === 0) {
    return (
      <EmptyState
        icon={AlertCircle}
        title={<Trans>Couldn&apos;t load preferences</Trans>}
        description={<Trans>Check your connection and try again.</Trans>}
      >
        <Button
          variant="outline"
          size="sm"
          onClick={() => prefs.refetch()}
          text={<Trans>Retry</Trans>}
        />
      </EmptyState>
    );
  }

  if (!isLoading && grouped.length === 0) {
    return (
      <EmptyState
        icon={Settings}
        title={<Trans>No notification settings yet</Trans>}
        description={
          <Trans>
            Notification options will appear here once they become available.
          </Trans>
        }
      />
    );
  }

  const renderGroup = (group: OrderedPreferenceGroup) => {
    const isOpen = openSet.has(group.category);
    const enabledCount = group.items.filter((item) => item.inApp).length;
    const totalCount = group.items.length;
    return (
      <Collapsible
        key={group.category}
        open={isOpen}
        onOpenChange={(next) => setSectionOpen(group.category, next)}
        className={cn(
          "flex flex-col gap-1",
          group.order === 0 && "order-1",
          group.order === 1 && "order-2",
          group.order === 2 && "order-3",
          group.order === 3 && "order-4",
          group.order === 4 && "order-5",
          group.order === 5 && "order-6",
          group.order === 6 && "order-7",
          group.order === 7 && "order-8",
          group.order === 8 && "order-9",
          group.order === 9 && "order-10",
          group.order === 10 && "order-11",
          group.order === 11 && "order-12",
        )}
      >
        <CollapsibleTrigger asChild>
          <button
            type="button"
            disabled={isLoading}
            className="hover:bg-accent flex w-full items-center justify-between gap-3 rounded-md px-2 py-1.5 text-left"
          >
            <span className="text-muted-foreground text-xs font-medium">
              {categoryLabel(group.category)}
              <span aria-hidden>{" · "}</span>
              <Trans>
                {enabledCount} of {totalCount} on
              </Trans>
            </span>
            {isOpen ? (
              <ChevronDown
                aria-hidden
                className="text-muted-foreground size-4"
              />
            ) : (
              <ChevronRight
                aria-hidden
                className="text-muted-foreground size-4"
              />
            )}
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          {group.items.map((item) => (
            <div
              key={item.kind}
              className="grid grid-cols-[1fr_auto_auto] items-center gap-3 px-2 py-1"
            >
              <label
                htmlFor={`notif-inapp-${item.kind}`}
                className="min-w-0 cursor-pointer text-sm"
              >
                {kindLabel(item.kind)}
              </label>
              {hasEmailChannel(item.kind) ? (
                <Switch
                  size="lg"
                  id={`notif-email-${item.kind}`}
                  aria-label={`${t`Email notifications`}: ${t(kindLabelText(item.kind))}`}
                  checked={item.email}
                  thumbIcon={<MailBold />}
                  disabled={isLoading}
                  onCheckedChange={(value) =>
                    toggleKindPref({
                      kind: item.kind,
                      channel: "email",
                      value,
                    })
                  }
                />
              ) : (
                <span aria-hidden />
              )}
              <Switch
                size="lg"
                id={`notif-inapp-${item.kind}`}
                aria-label={`${t`In-app notifications`}: ${t(kindLabelText(item.kind))}`}
                checked={LOCKED_INAPP_KINDS.has(item.kind) || item.inApp}
                thumbIcon={<BellBold />}
                disabled={LOCKED_INAPP_KINDS.has(item.kind)}
                onCheckedChange={(value) =>
                  toggleKindPref({
                    kind: item.kind,
                    channel: "inApp",
                    value,
                  })
                }
              />
            </div>
          ))}
        </CollapsibleContent>
      </Collapsible>
    );
  };

  return (
    <div className="@container flex min-h-0 flex-col gap-4 pb-3">
      <div className="border-border flex items-center justify-between gap-3 rounded-lg border p-3">
        <div className="min-w-0">
          <p className="text-sm font-medium">
            <Trans>Email notifications</Trans>
          </p>
          <p className="text-muted-foreground text-xs">
            <Trans>
              Pause every activity email at once, or use the per-category
              switches below.
            </Trans>
          </p>
        </div>
        <Switch
          size="lg"
          id="notif-email-all"
          aria-label={t`All activity emails`}
          checked={!allEmailOff}
          thumbIcon={<MailBold />}
          onCheckedChange={toggleAllEmail}
          disabled={isLoading}
        />
      </div>
      <div className="flex flex-col gap-0.5">
        <p className="text-sm font-medium">
          <Trans>In-app notifications</Trans>
        </p>
        <p className="text-muted-foreground text-xs">
          <Trans>
            Choose what reaches your notification list. Individual link settings
            can turn these off as well.
          </Trans>
        </p>
      </div>
      <div className="grid grid-cols-1 gap-x-4 px-2 @min-[42rem]:grid-cols-2">
        {[0, 1].map((column) => (
          <div
            key={column}
            className={
              column === 0
                ? "grid grid-cols-[1fr_auto_auto] items-center gap-3"
                : "hidden grid-cols-[1fr_auto_auto] items-center gap-3 @min-[42rem]:grid"
            }
          >
            <span />
            <span className="text-muted-foreground text-xs">
              <Trans>Email</Trans>
            </span>
            <span className="text-muted-foreground text-xs">
              <Trans>In-app</Trans>
            </span>
          </div>
        ))}
      </div>
      {isLoading ? (
        <PreferencesRowsSkeleton />
      ) : (
        <div className="flex flex-col gap-3 @min-[42rem]:grid @min-[42rem]:grid-cols-2 @min-[42rem]:gap-x-4">
          {columns.map((column, columnIndex) => (
            <div
              key={columnIndex}
              className="contents @min-[42rem]:flex @min-[42rem]:flex-col @min-[42rem]:gap-3"
            >
              {column.map(renderGroup)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
