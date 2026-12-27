"use client";

import { useCallback, useState, useTransition } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@hvelv/ui/components/card";

import { OrgIcon } from "@/features/organization/components/OrgIcon";
import { OrgIconPicker } from "@/features/organization/components/OrgIconPicker";
import {
  parseOrgIcon,
  serializeOrgIcon,
  type Icon,
} from "@/features/organization/shared/utils/orgIcon.ts";
import { syncOrgLogoCache } from "@/features/organization/shared/utils/syncOrgLogoCache.ts";
import { useUploadImage } from "@/hooks/upload/useUploadImage";
import { updateOrg } from "@/lib/actions/org";
import { isHostedImageUrl } from "@/lib/storage/hostedImageUrl";

interface OrganizationIconFieldProps {
  organizationId: string;
  organizationSlug: string;
  organizationName: string;
  defaultLogo?: string | null | undefined;
  isLoading?: boolean | undefined;
}

export function OrganizationIconField({
  organizationId,
  organizationSlug,
  organizationName,
  defaultLogo = null,
  isLoading = false,
}: OrganizationIconFieldProps) {
  const { t } = useLingui();
  const [icon, setIcon] = useState<Icon>(() =>
    parseOrgIcon(defaultLogo, organizationName),
  );
  const [isPending, startTransition] = useTransition();
  const { uploadImage } = useUploadImage();

  const commitLogo = useCallback(
    async (nextLogo: string | null, nextIcon: Icon) => {
      setIcon(nextIcon);
      syncOrgLogoCache(organizationId, organizationSlug, nextLogo);
    },
    [organizationId, organizationSlug],
  );

  const resolvePersistableIcon = useCallback(
    async (nextIcon: Icon): Promise<Icon> => {
      if (nextIcon.type !== "url") {
        return nextIcon;
      }

      const imageSource = nextIcon.src.trim();
      if (!imageSource) {
        throw new Error(t`Organization icon is empty`);
      }

      if (isHostedImageUrl(imageSource)) {
        return { type: "url", src: imageSource };
      }

      if (
        imageSource.startsWith("https://") ||
        imageSource.startsWith("http://")
      ) {
        return { type: "url", src: imageSource };
      }

      if (!imageSource.startsWith("data:image/")) {
        throw new Error(t`Unsupported organization icon image`);
      }

      const uploadedUrl = await uploadImage({
        imageSource,
        organizationId,
        organizationSlug,
        imageType: "metadata",
        imageSubtype: "logo",
      });

      if (!uploadedUrl || !isHostedImageUrl(uploadedUrl)) {
        throw new Error(t`Failed to upload organization icon`);
      }

      return { type: "url", src: uploadedUrl };
    },
    [organizationId, organizationSlug, t, uploadImage],
  );

  const runLogoAction = useCallback(
    (
      action: () => Promise<void>,
      successMessage: string,
      errorMessage: string,
    ) => {
      startTransition(async () => {
        try {
          await action();
          toast.success(successMessage);
        } catch (error) {
          console.error(errorMessage, error);
          toast.error(error instanceof Error ? error.message : errorMessage);
        }
      });
    },
    [],
  );

  const handleSelect = useCallback(
    (nextIcon: Icon) => {
      runLogoAction(
        async () => {
          const iconToSave = await resolvePersistableIcon(nextIcon);
          const serializedLogo = serializeOrgIcon(iconToSave);

          const result = await updateOrg({
            organizationId,
            logo: serializedLogo,
          });

          if (!result.success) {
            throw new Error(
              result.error || t`Failed to update organization icon`,
            );
          }

          await commitLogo(serializedLogo, iconToSave);
        },
        t`Organization icon updated`,
        t`Failed to update organization icon`,
      );
    },
    [commitLogo, organizationId, resolvePersistableIcon, runLogoAction, t],
  );

  const handleRemove = useCallback(() => {
    runLogoAction(
      async () => {
        const result = await updateOrg({
          organizationId,
          logo: null,
        });

        if (!result.success) {
          throw new Error(
            result.error || t`Failed to remove organization icon`,
          );
        }

        await commitLogo(null, parseOrgIcon(null, organizationName));
      },
      t`Organization icon removed`,
      t`Failed to remove organization icon`,
    );
  }, [commitLogo, organizationId, organizationName, runLogoAction, t]);

  return (
    <Card className="gap-0 p-0!">
      <CardHeader className="flex flex-col gap-0 border-b py-2!">
        <CardTitle className="text-base font-medium">
          {t`Organization Icon`}
        </CardTitle>
        <CardDescription className="text-xs">
          {t`Choose an emoji or upload an image to represent your organization.`}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-y-2 border-b px-6 py-4 last:border-none">
        <div className="flex flex-col gap-2 md:grid md:grid-cols-12">
          <div className="col-span-4 flex flex-col gap-2">
            <span className="text-sm font-medium">{t`Icon`}</span>
          </div>
          <div
            className="col-span-8 flex flex-col gap-1"
            aria-busy={isLoading || undefined}
          >
            <OrgIconPicker
              disabled={isPending || isLoading}
              onSelect={handleSelect}
              onRemove={handleRemove}
            >
              <OrgIcon name={organizationName} icon={icon} size="lg" />
            </OrgIconPicker>
            <p className="text-muted-foreground text-xs">
              {t`Click to change. Emoji, upload, or paste an image link.`}
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
