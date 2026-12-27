"use client";

import { useRef, useState, type PropsWithChildren } from "react";
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { Button } from "@hvelv/ui/components/button";
import { RefreshCw, Search } from "@hvelv/ui/components/icons";
import { Input } from "@hvelv/ui/components/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@hvelv/ui/components/popover";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@hvelv/ui/components/tabs";
import { cn } from "@hvelv/ui/lib/utils";

import type { Icon } from "@/features/organization/shared/utils/orgIcon.ts";

import { EmojiPanel, type EmojiPanelHandle } from "./EmojiPanel";
import { pickRandomOrgEmoji, type EmojiCategoryId } from "./emojis";
import { LinkPanel } from "./LinkPanel";
import { UploadPanel } from "./UploadPanel";

type OrgIconPickerTab = "emoji" | "upload" | "link";

const CATEGORY_SHORTCUTS: {
  id: EmojiCategoryId;
  glyph: string;
  label: MessageDescriptor;
}[] = [
  { id: "smileys", glyph: "😀", label: msg`Smileys & Emotion` },
  { id: "people", glyph: "👋", label: msg`People & Body` },
  { id: "nature", glyph: "🐻", label: msg`Animals & Nature` },
  { id: "food", glyph: "🍔", label: msg`Food & Drink` },
  { id: "travel", glyph: "✈️", label: msg`Travel & Places` },
  { id: "activities", glyph: "⚽", label: msg`Activities` },
  { id: "objects", glyph: "💡", label: msg`Objects` },
  { id: "symbols", glyph: "❤️", label: msg`Symbols` },
  { id: "flags", glyph: "🏳️", label: msg`Flags` },
];

interface OrgIconPickerProps extends PropsWithChildren {
  disabled?: boolean | undefined;
  className?: string | undefined;
  onSelect: (icon: Icon) => void;
  onRemove: () => void;
  open?: boolean | undefined;
  onOpenChange?: ((open: boolean) => void) | undefined;
}

export function OrgIconPicker({
  children,
  disabled,
  className,
  onSelect,
  onRemove,
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
}: OrgIconPickerProps) {
  const { t } = useLingui();
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const [tab, setTab] = useState<OrgIconPickerTab>("emoji");
  const [emojiQuery, setEmojiQuery] = useState("");
  const emojiPanelRef = useRef<EmojiPanelHandle | null>(null);

  const handleOpenChange = (next: boolean) => {
    if (disabled) return;
    if (next) {
      setTab("emoji");
      setEmojiQuery("");
    }
    controlledOnOpenChange?.(next);
    if (controlledOpen === undefined) {
      setInternalOpen(next);
    }
  };

  const selectAndClose = (icon: Icon) => {
    onSelect(icon);
    handleOpenChange(false);
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild disabled={disabled}>
        <button
          type="button"
          disabled={disabled}
          className={cn(
            "hover:bg-muted/50 focus-visible:ring-ring inline-flex size-fit cursor-pointer items-center justify-center overflow-hidden rounded-md p-0 outline-none focus-visible:ring-2",
            "disabled:pointer-events-none disabled:opacity-60",
            className,
          )}
          aria-label={t`Change organization icon`}
        >
          {children}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        sideOffset={6}
        className="w-[25.5rem] gap-0 overflow-hidden p-0"
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <Tabs
          value={tab}
          onValueChange={(next) => setTab(next as OrgIconPickerTab)}
          className="gap-0"
        >
          <div className="flex items-center gap-2 border-b px-2 py-1.5">
            <TabsList className="shrink-0">
              <TabsTrigger value="emoji">{t`Emoji`}</TabsTrigger>
              <TabsTrigger value="upload">{t`Upload`}</TabsTrigger>
              <TabsTrigger value="link">{t`Link`}</TabsTrigger>
            </TabsList>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled}
              className="text-muted-foreground ml-auto h-7 px-2 text-xs"
              onClick={() => {
                onRemove();
                handleOpenChange(false);
              }}
              text={t`Remove`}
            />
          </div>

          <div className="px-2 pt-2">
            <TabsContent value="emoji" className="mt-0 flex flex-col gap-2">
              <div className="flex items-center gap-1.5">
                <div className="relative min-w-0 flex-1">
                  <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2" />
                  <Input
                    value={emojiQuery}
                    onChange={(event) => setEmojiQuery(event.target.value)}
                    placeholder={t`Filter…`}
                    disabled={disabled}
                    className="h-7 pr-2 pl-7 text-xs"
                    aria-label={t`Filter emoji`}
                  />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={disabled}
                  className="text-muted-foreground h-7 shrink-0 gap-1 px-1.5 text-xs"
                  onClick={() => {
                    void pickRandomOrgEmoji()
                      .then((emoji) =>
                        selectAndClose({ type: "emoji", src: emoji.emoji }),
                      )
                      .catch(() => toast.error(t`Could not load emoji`));
                  }}
                  icon={<RefreshCw className="size-3.5" />}
                  text={t`Random`}
                />
              </div>

              <EmojiPanel
                panelRef={emojiPanelRef}
                disabled={disabled}
                query={emojiQuery}
                onSelect={(emoji) =>
                  selectAndClose({ type: "emoji", src: emoji })
                }
              />
            </TabsContent>

            <TabsContent value="upload" className="mt-0 pb-2">
              <UploadPanel
                disabled={disabled}
                onSelect={(src) => selectAndClose({ type: "url", src })}
                onCancel={() => handleOpenChange(false)}
              />
            </TabsContent>

            <TabsContent value="link" className="mt-0 pb-2">
              <LinkPanel
                disabled={disabled}
                onSelect={(src) => selectAndClose({ type: "url", src })}
                onCancel={() => handleOpenChange(false)}
              />
            </TabsContent>
          </div>
        </Tabs>

        {tab === "emoji" ? (
          <div className="border-border flex items-center gap-0.5 border-t px-1.5 py-1">
            {CATEGORY_SHORTCUTS.map((shortcut) => (
              <button
                key={shortcut.id}
                type="button"
                disabled={disabled}
                title={t(shortcut.label)}
                aria-label={t(shortcut.label)}
                onClick={() =>
                  emojiPanelRef.current?.scrollToCategory(shortcut.id)
                }
                className={cn(
                  "text-muted-foreground hover:bg-muted hover:text-foreground flex size-7 items-center justify-center rounded-md text-sm outline-none",
                  "focus-visible:ring-ring focus-visible:ring-2",
                  disabled && "pointer-events-none opacity-50",
                )}
              >
                <span className="leading-none select-none">
                  {shortcut.glyph}
                </span>
              </button>
            ))}
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
