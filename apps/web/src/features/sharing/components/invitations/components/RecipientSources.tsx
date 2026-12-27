"use client";

import * as React from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { toast } from "sonner";
import { useDebouncedCallback } from "use-debounce";

import { asOrganizationId } from "@hvelv/shared/lib/ids";
import { normalizeEmail } from "@hvelv/shared/lib/recipientEmails";
import { Button } from "@hvelv/ui/components/button";
import { Checkbox } from "@hvelv/ui/components/checkbox";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@hvelv/ui/components/command";
import { Shield, Tags, Users } from "@hvelv/ui/components/icons";
import { Label } from "@hvelv/ui/components/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@hvelv/ui/components/popover";
import { ScrollText } from "@hvelv/ui/components/scrollText";
import { Skeleton } from "@hvelv/ui/components/skeleton";
import { cn } from "@hvelv/ui/lib/utils";

import { DropdownSelect } from "@/components/common/forms/DropdownSelect";
import { useLink } from "@/features/links";
import { useViewers } from "@/features/sharing/hooks/access/useViewers";
import { emailsFromAllowList } from "@/features/sharing/shared/invitations/shared.ts";
import { buildTagDropdownOptions, useTagOptions } from "@/features/tags";
import { contactEmailsForInvite } from "@/lib/actions/contactInvite";
import { toggleSetValue } from "@/lib/utils/toggleSetValue";

const SEARCH_DEBOUNCE_MS = 220;

interface RecipientSourcesProps {
  organizationSlug: string;
  organizationId: string;
  linkId: string | null;
  enabled: boolean;
  onAddEmails: (emails: string[]) => void;
}

function ContactPicker({
  organizationSlug,
  organizationId,
  enabled,
  isLoading = false,
  onAddEmails,
}: {
  organizationSlug: string;
  organizationId: string;
  enabled: boolean;
  isLoading?: boolean | undefined;
  onAddEmails: (emails: string[]) => void;
}) {
  const { t } = useLingui();
  const [open, setOpen] = React.useState(false);
  const [searchInput, setSearchInput] = React.useState("");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [pendingEmails, setPendingEmails] = React.useState<Set<string>>(
    () => new Set(),
  );

  const debouncedSetSearch = useDebouncedCallback((query: string) => {
    setSearchQuery(query);
  }, SEARCH_DEBOUNCE_MS);

  const resetPickerState = React.useCallback(() => {
    debouncedSetSearch.cancel();
    setSearchInput("");
    setSearchQuery("");
    setPendingEmails(new Set());
  }, [debouncedSetSearch]);

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      resetPickerState();
    }
    setOpen(next);
  };

  const {
    viewers,
    total,
    isPending,
    error: viewersError,
  } = useViewers({
    organizationSlug,
    organizationId,
    enabled: enabled && open,
    search: searchQuery.trim() || undefined,
    perPage: 50,
    sort: JSON.stringify([{ id: "email", desc: false }]),
  });
  const showLoading = isLoading || isPending;
  const searchCapped = total > viewers.length;
  const totalContacts = total;

  const pendingSet = pendingEmails;
  const selectedCount = pendingSet.size;
  const shownContacts = viewers.length;

  const toggleEmail = (email: string) => {
    const normalized = email.trim().toLowerCase();
    if (!normalized) return;
    setPendingEmails((prev) => {
      return toggleSetValue(prev, normalized);
    });
  };

  const handleAddSelected = () => {
    const emails = Array.from(pendingSet);
    const count = emails.length;
    if (count === 0) return;
    onAddEmails(emails);
    toast.success(t`Added ${count} contact(s)`);
    resetPickerState();
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          icon={<Users className="h-4 w-4" />}
          text={t`Browse contacts`}
          className="w-full justify-center"
        />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-[min(24rem,calc(100vw-2rem))] p-0"
      >
        <Command shouldFilter={false}>
          <CommandInput
            placeholder={t`Search contacts…`}
            value={searchInput}
            onValueChange={(value) => {
              setSearchInput(value);
              debouncedSetSearch(value.trim());
            }}
          />
          <CommandList className="max-h-64">
            {viewersError ? (
              <div className="text-muted-foreground p-4 text-center text-sm">
                <Trans>Could not load contacts. Try again.</Trans>
              </div>
            ) : (
              <>
                {showLoading ? (
                  <CommandGroup aria-busy="true">
                    {Array.from({ length: 3 }).map((_, index) => (
                      <CommandItem
                        key={`contact-loading-${index}`}
                        value={`contact-loading-${index}`}
                        disabled
                      >
                        <Checkbox
                          checked={false}
                          disabled
                          tabIndex={-1}
                          aria-hidden
                          className="pointer-events-none"
                        />
                        <Skeleton className="h-4 min-w-0 flex-1" />
                      </CommandItem>
                    ))}
                  </CommandGroup>
                ) : (
                  <>
                    <CommandEmpty>
                      <Trans>No contacts found</Trans>
                    </CommandEmpty>
                    <CommandGroup>
                      {viewers.map((viewer) => {
                        const email = viewer.email.trim().toLowerCase();
                        const hasEmail = normalizeEmail(email) !== null;
                        const isSelected = hasEmail && pendingSet.has(email);
                        return (
                          <CommandItem
                            key={viewer.id}
                            value={`${viewer.email} ${viewer.id}`}
                            aria-selected={isSelected}
                            disabled={!hasEmail}
                            onSelect={() => {
                              if (!hasEmail) return;
                              toggleEmail(email);
                            }}
                          >
                            <Checkbox
                              checked={isSelected}
                              disabled={!hasEmail}
                              tabIndex={-1}
                              aria-hidden
                              className="pointer-events-none"
                            />
                            <ScrollText className="flex-1">
                              {viewer.email}
                            </ScrollText>
                          </CommandItem>
                        );
                      })}
                    </CommandGroup>
                    {searchCapped ? (
                      <div className="text-muted-foreground px-2 py-1.5 text-xs">
                        <Trans>
                          Showing {shownContacts} of {totalContacts} contacts.
                          Refine the search to see the rest.
                        </Trans>
                      </div>
                    ) : null}
                  </>
                )}
              </>
            )}
          </CommandList>
        </Command>
        <div className="border-border flex items-center justify-between gap-2 border-t px-3 py-2">
          <span className="text-muted-foreground text-xs">
            {selectedCount > 0
              ? t`${selectedCount} selected`
              : t`Select contacts to add`}
          </span>
          <Button
            type="button"
            size="sm"
            disabled={selectedCount === 0}
            onClick={handleAddSelected}
            text={t`Add selected`}
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function RecipientSources({
  organizationSlug,
  organizationId,
  linkId,
  enabled,
  onAddEmails,
}: RecipientSourcesProps) {
  const { t } = useLingui();
  const tagOptions = useTagOptions(organizationSlug, organizationId);
  const [selectedTagId, setSelectedTagId] = React.useState<string | null>(null);
  const [tagLoading, setTagLoading] = React.useState(false);

  const { link } = useLink({
    organizationSlug,
    organizationId,
    linkId: linkId ?? "",
    enabled: enabled && Boolean(linkId),
  });

  const allowListEmails = React.useMemo(
    () => emailsFromAllowList(link?.allowList ?? []),
    [link?.allowList],
  );

  const tagDropdownOptions = React.useMemo(
    () => buildTagDropdownOptions(tagOptions),
    [tagOptions],
  );

  const addByTag = async () => {
    if (!selectedTagId) return;
    setTagLoading(true);
    try {
      const result = await contactEmailsForInvite({
        organizationId: asOrganizationId(organizationId),
        tagIds: selectedTagId ? [selectedTagId] : [],
        isArchived: false,
      });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      const tagEmails = result.data.emails;
      if (tagEmails.length === 0) {
        toast.error(t`No contacts with email addresses match this tag`);
        return;
      }
      const tagCount = tagEmails.length;
      onAddEmails(tagEmails);
      toast.success(t`Added ${tagCount} contact(s) from tag`);
    } finally {
      setTagLoading(false);
    }
  };

  const addAllowList = () => {
    const count = allowListEmails.length;
    if (count === 0) return;
    onAddEmails(allowListEmails);
    toast.success(t`Added ${count} email(s) from allow list`);
  };

  const hasTags = tagOptions.length > 0;
  const allowListCount = allowListEmails.length;
  const showAllowList = allowListCount > 0;

  return (
    <div className="grid gap-2">
      <Label>
        <Trans>Add from contacts</Trans>
      </Label>

      <div
        className={cn("grid gap-2", hasTags ? "grid-cols-3" : "grid-cols-1")}
      >
        <div className="min-w-0">
          <ContactPicker
            organizationSlug={organizationSlug}
            organizationId={organizationId}
            enabled={enabled}
            onAddEmails={onAddEmails}
          />
        </div>
        {hasTags ? (
          <>
            <div className="min-w-0">
              <DropdownSelect
                value={selectedTagId}
                placeholder={t`Select tag`}
                options={tagDropdownOptions}
                showSearch={tagOptions.length > 10}
                menuLabel={t`Tags`}
                searchPlaceholder={t`Search tags…`}
                triggerClassName="h-8 w-full min-w-0 border bg-background shadow-xs hover:bg-muted/50"
                onValueChange={setSelectedTagId}
              />
            </div>
            <div className="min-w-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!selectedTagId}
                loading={tagLoading}
                icon={<Tags className="h-4 w-4" />}
                text={t`Add tagged contacts`}
                className="w-full justify-center"
                onClick={() => void addByTag()}
              />
            </div>
          </>
        ) : null}
      </div>

      {showAllowList ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          icon={<Shield className="h-4 w-4" />}
          text={t`Add from allow list (${allowListCount})`}
          className="w-full justify-center"
          onClick={addAllowList}
        />
      ) : null}
    </div>
  );
}
