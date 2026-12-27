"use client";

import { useLingui } from "@lingui/react/macro";

import { HardDrive } from "@hvelv/ui/components/icons";
import { Kbd } from "@hvelv/ui/components/kbd";

import { RichMenuItem } from "@/components/common/RichMenuItem";

type ImportFromS3MenuContext = "library" | "existing_room" | "one_room";

type Props = {
  hasGrant: boolean;
  context: ImportFromS3MenuContext;
  onSelect: () => void;
};

export function ImportFromS3MenuItem({ hasGrant, context, onSelect }: Props) {
  const { t } = useLingui();

  const grantedDescription =
    context === "existing_room"
      ? t`Browse your bucket and copy folders into this dataroom`
      : context === "one_room"
        ? t`Browse your bucket and create a dataroom from folders`
        : t`Browse your bucket and copy folders into Hvelv`;

  return (
    <RichMenuItem
      icon={<HardDrive />}
      title={t`Import from S3`}
      description={
        hasGrant
          ? grantedDescription
          : t`Connect import in Storage settings first`
      }
      onSelect={onSelect}
      right={<Kbd>S</Kbd>}
    />
  );
}
