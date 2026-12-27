"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { Plus } from "@hvelv/ui/components/icons";
import { Kbd, KbdGroup } from "@hvelv/ui/components/kbd";
import { useKeyboardShortcut } from "@hvelv/ui/hooks/useKeyboardShortcut";

import { settingsNewUrl } from "@/lib/utils/routes/settingsRoutes";

interface CreateBrandKitButtonProps {
  organizationSlug: string;
}

const BRAND_KIT_KBD = (
  <KbdGroup>
    <Kbd>B</Kbd>
  </KbdGroup>
);

export function CreateBrandKitButton({
  organizationSlug,
}: CreateBrandKitButtonProps) {
  const { t } = useLingui();
  const router = useRouter();

  const handleCreate = useCallback(() => {
    router.push(settingsNewUrl(organizationSlug, "brand-kits"));
  }, [organizationSlug, router]);

  useKeyboardShortcut("b", handleCreate, { priority: 1 });

  return (
    <Button
      text={t`Create`}
      icon={<Plus className="h-4 w-4" />}
      onClick={handleCreate}
      shortcut={BRAND_KIT_KBD}
    />
  );
}
