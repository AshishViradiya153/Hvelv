import { msg } from "@lingui/core/macro";
import { z } from "zod";

import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

export function brandKitFormSchema(translate: MsgTr) {
  const optionalUrl = z
    .string()
    .trim()
    .refine(
      (v) => v === "" || /^https?:\/\//i.test(v),
      translate(msg`Enter a valid http(s) URL`),
    );

  return z.object({
    name: z
      .string()
      .trim()
      .min(1, translate(msg`Name is required`))
      .max(120),
    logo: z.string(),
    logoClickUrl: optionalUrl,
    banner: z.string(),
    authTitle: z.string().trim().max(120),
    dataroomContentLayout: z.enum(["TABLE", "GALLERY"]),
    appearanceMode: z.enum(["LIGHT", "DARK", "SYSTEM"]),
    showBanner: z.boolean(),
    showFolderTree: z.boolean(),
    showLastUpdatedDate: z.boolean(),
    isDefault: z.boolean(),
  });
}

export type BrandKitValues = z.infer<ReturnType<typeof brandKitFormSchema>>;

export const DEFAULT_BRAND_KIT_VALUES: BrandKitValues = {
  name: "",
  logo: "",
  logoClickUrl: "",
  banner: "",
  authTitle: "",
  dataroomContentLayout: "GALLERY",
  appearanceMode: "SYSTEM",
  showBanner: true,
  showFolderTree: true,
  showLastUpdatedDate: true,
  // Server forces default on the org's first kit; leave unchecked for later kits.
  isDefault: false,
};
