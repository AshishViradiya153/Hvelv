"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trans, useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { BannerDotsFallback } from "@hvelv/ui/components/bannerDotsFallback";
import { Button } from "@hvelv/ui/components/button";
import { Palette } from "@hvelv/ui/components/icons";
import { Kbd, KbdGroup } from "@hvelv/ui/components/kbd";
import { Skeleton } from "@hvelv/ui/components/skeleton";

import { EmptyStateCard } from "@/components/common/EmptyStateCard";
import type { BrandKit } from "@/features/content/server";
import { OrgIcon } from "@/features/organization/components/OrgIcon";
import { CreateBrandKitButton } from "@/features/organization/components/settings/brand-kits/CreateBrandKitButton";
import useBrandKits from "@/features/organization/hooks/brand/useBrandKits";
import { useOrg } from "@/features/organization/hooks/org/directory/useOrg";
import {
  normalizeRoomContentLayout,
  resolveBannerDisplayUrl,
} from "@/features/viewer";
import {
  deleteBrandKit,
  setDefaultBrandKit,
  unsetDefaultBrandKit,
} from "@/lib/actions/brandKit";
import { invalidateOrgBrandKits } from "@/lib/query/invalidation";
import { settingsEditUrl } from "@/lib/utils/routes/settingsRoutes";

import { DeleteBrandKitDialog } from "./dialogs/DeleteBrandKitDialog";

interface BrandKitsGridProps {
  organizationSlug: string;
}

function BrandKitCardBanner({
  bannerSrc,
  name,
  logo,
}: {
  bannerSrc: string | null;
  name: string;
  logo?: string | null | undefined;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const [prevBannerSrc, setPrevBannerSrc] = useState(bannerSrc);
  if (prevBannerSrc !== bannerSrc) {
    setPrevBannerSrc(bannerSrc);
    setImgFailed(false);
  }
  const showImg = Boolean(bannerSrc) && !imgFailed;
  return (
    <div className="bg-background relative h-24 overflow-hidden">
      {showImg && bannerSrc ? (
        // eslint-disable-next-line @next/next/no-img-element -- tenant-hosted banner URL, not a static asset
        <img
          src={bannerSrc}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
      ) : (
        <BannerDotsFallback
          withOverlay={false}
          idPrefix="brand-kit-card-dots"
        />
      )}
      <div className="bg-background/95 absolute bottom-2 left-3 flex max-w-[calc(100%-1.5rem)] items-center gap-1.5 rounded-md py-1 pr-2 pl-1.5 shadow">
        <OrgIcon name={name} logo={logo} size="xs" />
        <span className="text-foreground max-w-[140px] truncate text-xs font-medium">
          {name}
        </span>
      </div>
    </div>
  );
}

interface BrandKitCardProps {
  kit?: BrandKit | undefined;
  isLoading?: boolean | undefined;
  isPending?: boolean | undefined;
  onEdit: (kitId: string) => void;
  onToggleDefault: (kit: BrandKit) => void;
  onDelete: (kit: BrandKit) => void;
}

function BrandKitCard({
  kit,
  isLoading = false,
  isPending = false,
  onEdit,
  onToggleDefault,
  onDelete,
}: BrandKitCardProps) {
  const { t } = useLingui();
  const name = kit?.name ?? "";
  const bannerSrc = kit ? resolveBannerDisplayUrl(kit.banner) : null;
  const isDefault = kit?.isDefault ?? false;

  return (
    <div className="border-border bg-background overflow-hidden rounded-xl border shadow-sm">
      {isLoading ? (
        <div className="bg-background relative h-24 overflow-hidden">
          <Skeleton className="h-full w-full rounded-none" aria-hidden />
        </div>
      ) : (
        <BrandKitCardBanner
          bannerSrc={bannerSrc}
          name={name}
          logo={kit?.logo}
        />
      )}
      <div className="space-y-3 p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            {isLoading ? (
              <Skeleton className="h-4 w-32" aria-hidden />
            ) : (
              <p className="text-foreground truncate text-sm font-semibold">
                {name}
              </p>
            )}
            <div className="mt-1.5 flex flex-wrap gap-1">
              {isLoading ? (
                <>
                  <Skeleton className="h-4 w-12 rounded-md" aria-hidden />
                  <Skeleton className="h-4 w-12 rounded-md" aria-hidden />
                  <Skeleton className="h-4 w-12 rounded-md" aria-hidden />
                </>
              ) : (
                <>
                  <span className="bg-muted text-muted-foreground rounded-md px-1.5 py-0.5 text-[10px] font-medium">
                    {normalizeRoomContentLayout(kit?.dataroomContentLayout) ===
                    "TABLE"
                      ? t`Table`
                      : t`Gallery`}
                  </span>
                  <span className="bg-muted text-muted-foreground rounded-md px-1.5 py-0.5 text-[10px] font-medium">
                    {kit?.appearanceMode === "LIGHT"
                      ? t`Light`
                      : kit?.appearanceMode === "DARK"
                        ? t`Dark`
                        : t`System`}
                  </span>
                  {kit?.showBanner ? (
                    <span className="bg-muted text-muted-foreground rounded-md px-1.5 py-0.5 text-[10px] font-medium">
                      {t`Banner`}
                    </span>
                  ) : null}
                  {kit?.showFolderTree ? (
                    <span className="bg-muted text-muted-foreground rounded-md px-1.5 py-0.5 text-[10px] font-medium">
                      {t`Folder tree`}
                    </span>
                  ) : null}
                  {kit?.showLastUpdatedDate ? (
                    <span className="bg-muted text-muted-foreground rounded-md px-1.5 py-0.5 text-[10px] font-medium">
                      {t`Last updated`}
                    </span>
                  ) : null}
                </>
              )}
            </div>
          </div>
          {!isLoading && isDefault ? (
            <span className="bg-foreground text-background shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium">
              <Trans>Default</Trans>
            </span>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button
            size="sm"
            variant="outline"
            text={t`Edit`}
            disabled={isLoading || isPending}
            onClick={() => kit && onEdit(kit.id)}
          />
          {kit?.isDefault ? (
            <Button
              size="sm"
              variant="outline"
              text={t`Unset default`}
              disabled={isLoading || isPending}
              onClick={() => onToggleDefault(kit)}
            />
          ) : (
            <Button
              size="sm"
              variant="outline"
              text={t`Set default`}
              disabled={isLoading || isPending}
              onClick={() => kit && onToggleDefault(kit)}
            />
          )}
          <Button
            size="sm"
            variant="outline"
            text={t`Delete`}
            disabled={isLoading || isPending}
            onClick={() => kit && onDelete(kit)}
          />
        </div>
      </div>
    </div>
  );
}

export function BrandKitsGrid({ organizationSlug }: BrandKitsGridProps) {
  const { t } = useLingui();
  const { organizationId = "" } = useOrg();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    name: string;
  } | null>(null);

  const {
    brandKits,
    isPending: loading,
    error,
  } = useBrandKits({
    organizationSlug,
    organizationId,
  });

  const invalidate = async () => {
    await invalidateOrgBrandKits(organizationSlug);
  };

  const run = (
    action: () => Promise<{ success: boolean; error?: string | undefined }>,
    ok: string,
  ) => {
    startTransition(async () => {
      const result = await action();
      if (!result.success) {
        toast.error(result.error ?? t`Something went wrong`);
        return;
      }
      toast.success(ok);
      await invalidate();
    });
  };

  if (error) {
    return (
      <div className="text-muted-foreground text-sm">
        {t`Failed to load brand kits`}
      </div>
    );
  }

  if (loading) {
    return (
      <div className="grid gap-3 sm:grid-cols-2" aria-busy="true">
        {[0, 1].map((i) => (
          <BrandKitCard
            key={i}
            isLoading
            isPending={isPending}
            onEdit={() => {}}
            onToggleDefault={() => {}}
            onDelete={() => {}}
          />
        ))}
      </div>
    );
  }

  if (brandKits.length === 0) {
    return (
      <EmptyStateCard
        icon={Palette}
        title={<Trans>No brand kits yet</Trans>}
        description={
          <Trans>
            Press{" "}
            <KbdGroup>
              <Kbd>B</Kbd>
            </KbdGroup>{" "}
            to create a brand kit for your links.
          </Trans>
        }
      >
        <CreateBrandKitButton organizationSlug={organizationSlug} />
      </EmptyStateCard>
    );
  }

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        {brandKits.map((kit) => (
          <BrandKitCard
            key={kit.id}
            kit={kit}
            isPending={isPending}
            onEdit={(kitId) =>
              router.push(
                settingsEditUrl(organizationSlug, "brand-kits", kitId),
              )
            }
            onToggleDefault={(target) =>
              run(
                () =>
                  target.isDefault
                    ? unsetDefaultBrandKit({
                        id: target.id,
                        organizationId,
                      })
                    : setDefaultBrandKit({
                        id: target.id,
                        organizationId,
                      }),
                target.isDefault ? t`Default unset` : t`Default updated`,
              )
            }
            onDelete={(target) =>
              setDeleteTarget({ id: target.id, name: target.name })
            }
          />
        ))}
      </div>

      <DeleteBrandKitDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        kitName={deleteTarget?.name ?? ""}
        isPending={isPending}
        onConfirm={() => {
          if (!deleteTarget) return;
          const { id } = deleteTarget;
          setDeleteTarget(null);
          run(
            () => deleteBrandKit({ id, organizationId }),
            t`Brand kit deleted`,
          );
        }}
      />
    </>
  );
}
