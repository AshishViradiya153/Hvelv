import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";

import {
  LINK_ADVANCED_FILTER,
  type LinkAdvancedToken,
} from "@/lib/constants/linkFilters";

export const LINK_FILTER_DESCRIPTORS: {
  value: LinkAdvancedToken;
  label: MessageDescriptor;
}[] = [
  { value: LINK_ADVANCED_FILTER.AGREEMENT_ON, label: msg`Agreement on` },
  { value: LINK_ADVANCED_FILTER.AGREEMENT_OFF, label: msg`Agreement off` },
  {
    value: LINK_ADVANCED_FILTER.EMAIL_AUTH_ON,
    label: msg`Email authentication on`,
  },
  {
    value: LINK_ADVANCED_FILTER.EMAIL_AUTH_OFF,
    label: msg`Email authentication off`,
  },
  {
    value: LINK_ADVANCED_FILTER.EMAIL_REQUIRED_ON,
    label: msg`Email required on`,
  },
  {
    value: LINK_ADVANCED_FILTER.EMAIL_REQUIRED_OFF,
    label: msg`Email required off`,
  },
  { value: LINK_ADVANCED_FILTER.PASSWORD_HAS, label: msg`Has password` },
  { value: LINK_ADVANCED_FILTER.PASSWORD_NONE, label: msg`No password` },
  {
    value: LINK_ADVANCED_FILTER.SCREENSHOT_ON,
    label: msg`Screenshot protection on`,
  },
  {
    value: LINK_ADVANCED_FILTER.SCREENSHOT_OFF,
    label: msg`Screenshot protection off`,
  },
  { value: LINK_ADVANCED_FILTER.WATERMARK_ON, label: msg`Watermark on` },
  { value: LINK_ADVANCED_FILTER.WATERMARK_OFF, label: msg`Watermark off` },
];
