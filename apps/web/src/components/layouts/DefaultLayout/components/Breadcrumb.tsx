"use client";

import React from "react";
import Link from "next/link";
import { useLingui } from "@lingui/react/macro";

import {
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  Breadcrumb as BreadcrumbPrimitive,
  BreadcrumbSeparator,
} from "@hvelv/ui/components/breadcrumb";
import {
  BarChart3,
  Bell,
  ChevronLeft,
  CircleQuestionMark,
  CircleUserRound,
  Code,
  Cog,
  CreditCard,
  Download,
  Files,
  FileText,
  Folder,
  Globe,
  HardDrive,
  History,
  Inbox,
  KeyRound,
  LayoutGrid,
  Link2,
  ListTodo,
  LockerIcon,
  Mail,
  MailPlus,
  Palette,
  Pencil,
  Plus,
  ShieldCheck,
  Sliders,
  Stamp,
  Tags,
  Trash2,
  Users,
  Webhook,
  type LucideIcon,
} from "@hvelv/ui/components/icons";
import { useSidebar } from "@hvelv/ui/components/sidebar";
import { cn } from "@hvelv/ui/lib/utils";

import type { Breadcrumbs, CrumbIcon } from "@/lib/utils/breadcrumb";

const CRUMB_ICONS: Record<CrumbIcon, LucideIcon> = {
  agreements: Stamp,
  analytics: BarChart3,
  apiKeys: KeyRound,
  auditLog: FileText,
  billing: CreditCard,
  brandKits: Palette,
  contact: CircleUserRound,
  contacts: Users,
  content: Folder,
  dataroom: LockerIcon,
  datarooms: LockerIcon,
  deleted: Trash2,
  developers: Code,
  document: FileText,
  documents: FileText,
  domain: Globe,
  downloads: Download,
  edit: Pencil,
  emailInvitations: Mail,
  fileRequests: Inbox,
  folder: Folder,
  general: Sliders,
  group: Users,
  groups: Users,
  invitations: MailPlus,
  links: Link2,
  linkPreset: Link2,
  members: Users,
  new: Plus,
  newFiles: Files,
  notifications: Bell,
  organization: FileText,
  overview: LayoutGrid,
  permissions: ShieldCheck,
  qa: CircleQuestionMark,
  settings: Cog,
  storage: HardDrive,
  tags: Tags,
  tasks: ListTodo,
  versions: History,
  watermark: Stamp,
  webhooks: Webhook,
};

function CrumbIconMark({ icon }: { icon?: CrumbIcon | undefined }) {
  if (!icon) {
    return null;
  }
  const Icon = CRUMB_ICONS[icon];
  return <Icon className="size-4 shrink-0" aria-hidden />;
}

interface BreadcrumbProps {
  items: Breadcrumbs["items"];
  shouldShow: boolean;
  className?: string | undefined;
}

export function Breadcrumb({ items, shouldShow, className }: BreadcrumbProps) {
  const { t } = useLingui();
  const { isMobile } = useSidebar();

  if (!shouldShow || items.length === 0) {
    return null;
  }

  if (isMobile) {
    const current = items[items.length - 1];
    const previous = items.length >= 2 ? items[items.length - 2] : null;
    if (!current) {
      return null;
    }

    if (!previous) {
      const currentLabel =
        typeof current.label === "string" ? current.label : "";
      return (
        <BreadcrumbPrimitive
          aria-label={t`Breadcrumb`}
          className={cn("min-w-0", className)}
        >
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbPage
                title={currentLabel}
                className="inline-flex min-w-0 items-center gap-1.5 text-sm font-medium"
              >
                <CrumbIconMark icon={current.icon} />
                <span className="truncate">{current.label}</span>
              </BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </BreadcrumbPrimitive>
      );
    }

    const previousLabel =
      typeof previous.label === "string" ? previous.label : "";

    return (
      <BreadcrumbPrimitive
        aria-label={t`Breadcrumb`}
        className={cn("min-w-0", className)}
      >
        <BreadcrumbList>
          <BreadcrumbItem>
            {previous.href ? (
              <Link
                href={previous.href}
                title={previousLabel}
                aria-label={t`Back to ${previousLabel}`}
                className="text-muted-foreground hover:text-foreground inline-flex min-w-0 items-center gap-0.5 overflow-hidden text-sm no-underline transition-colors"
              >
                <ChevronLeft
                  className="size-4 shrink-0 rtl:rotate-180"
                  aria-hidden
                />
                <span className="truncate">{previous.label}</span>
              </Link>
            ) : (
              <span
                title={previousLabel}
                className="text-muted-foreground inline-flex min-w-0 items-center gap-0.5 overflow-hidden text-sm"
              >
                <ChevronLeft
                  className="size-4 shrink-0 rtl:rotate-180"
                  aria-hidden
                />
                <span className="truncate">{previous.label}</span>
              </span>
            )}
          </BreadcrumbItem>
        </BreadcrumbList>
      </BreadcrumbPrimitive>
    );
  }

  return (
    <BreadcrumbPrimitive
      aria-label={t`Breadcrumb`}
      className={cn("w-full", className)}
    >
      <BreadcrumbList>
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          const label = typeof item.label === "string" ? item.label : "";

          return (
            <React.Fragment key={`crumb-${index}-${item.href ?? label}`}>
              <BreadcrumbItem
                className={cn(isLast ? "min-w-0 shrink" : "shrink-0")}
              >
                {item.href && !item.isActive ? (
                  <BreadcrumbLink asChild>
                    <Link
                      href={item.href}
                      title={label}
                      className={cn(
                        "inline-flex items-center gap-1.5",
                        item.className,
                      )}
                    >
                      <CrumbIconMark icon={item.icon} />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  </BreadcrumbLink>
                ) : (
                  <BreadcrumbPage
                    title={label}
                    className={cn(
                      "inline-flex items-center gap-1.5",
                      item.className,
                    )}
                  >
                    <CrumbIconMark icon={item.icon} />
                    <span className="truncate">{item.label}</span>
                  </BreadcrumbPage>
                )}
              </BreadcrumbItem>
              {!isLast ? <BreadcrumbSeparator /> : null}
            </React.Fragment>
          );
        })}
      </BreadcrumbList>
    </BreadcrumbPrimitive>
  );
}
