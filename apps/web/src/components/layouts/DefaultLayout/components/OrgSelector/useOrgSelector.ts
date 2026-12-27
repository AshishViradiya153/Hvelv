"use client";

import { useCallback, useMemo, useState } from "react";
import { useParams } from "next/navigation";

import { orgPlanLabel } from "@hvelv/stripe/catalog";

import { usePlanLabels } from "@/features/billing/components/plans";
import useOrganizations from "@/features/organization/hooks/org/directory/useOrganizations";
import { useActiveOrganization } from "@/features/organization/hooks/org/switcher/useActiveOrganization";
import { useCreateGate } from "@/features/organization/hooks/org/switcher/useCreateOrg";
import { useSwitchOrg } from "@/features/organization/hooks/org/switcher/useSwitchOrg";

export function useOrgSelector() {
  const params = useParams();
  const routeSlug = params["slug"] != null ? String(params["slug"]) : undefined;
  const [searchQuery, setSearchQuery] = useState("");
  const [isCreateOrgOpen, setCreateOrgOpen] = useState(false);
  const { planLabels, trialPlanLabels, noPlanLabel } = usePlanLabels();
  const { guard, GateDialog, isPending: gateIsPending } = useCreateGate();

  const openCreateOrg = useCallback(() => {
    guard(() => setCreateOrgOpen(true));
  }, [guard]);

  const {
    organizations,
    isPending: orgsIsPending,
    error: organizationsError,
    refetch: refreshOrganizations,
  } = useOrganizations();
  const { activeOrganization } = useActiveOrganization();
  const { switchOrg, pending } = useSwitchOrg();

  const org = useMemo(() => {
    if (activeOrganization) return activeOrganization;
    if (!routeSlug || routeSlug === "current") return null;
    return organizations.find((o) => o.slug === routeSlug) ?? null;
  }, [activeOrganization, organizations, routeSlug]);

  // Prefer resolved org; otherwise title-case the URL slug (SSR-safe, no localStorage).
  const displayOrg = useMemo(() => {
    if (org) {
      return {
        id: org.id,
        slug: org.slug,
        name: org.name,
        logo: org.logo ?? null,
      };
    }
    if (!routeSlug || routeSlug === "current") return null;
    const pretty = routeSlug
      .split(/[-_]/)
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" ");
    return {
      id: "",
      slug: routeSlug,
      name: pretty || routeSlug,
      logo: null,
    };
  }, [org, routeSlug]);

  const planLabel = useMemo(() => {
    if (!displayOrg?.slug) return null;
    const listOrg = organizations.find((o) => o.slug === displayOrg.slug);
    if (!listOrg) return null;
    return orgPlanLabel(listOrg.subscription, {
      planLabels,
      trialPlanLabels,
      noPlanLabel,
    });
  }, [displayOrg, organizations, planLabels, trialPlanLabels, noPlanLabel]);

  const loading = !displayOrg && !routeSlug && orgsIsPending;

  const filteredOrganizations = useMemo(() => {
    if (!searchQuery.trim()) return organizations;

    const query = searchQuery.toLowerCase();
    return organizations.filter(
      (o) =>
        o.name.toLowerCase().includes(query) ||
        o.slug.toLowerCase().includes(query),
    );
  }, [organizations, searchQuery]);

  const handleRetry = useCallback(() => {
    void refreshOrganizations();
  }, [refreshOrganizations]);

  return {
    org,
    displayOrg,
    planLabel,
    loading,
    organizationsError,
    filteredOrganizations,
    searchQuery,
    setSearchQuery,
    pending,
    switchOrg,
    openCreateOrg,
    gateIsPending,
    GateDialog,
    isCreateOrgOpen,
    closeCreateOrgDialog: () => setCreateOrgOpen(false),
    handleRetry,
  };
}
