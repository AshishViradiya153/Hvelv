export function invitesPath(_organizationSlug: string, linkId: string): string {
  return `/api/v1/links/${linkId}/invitations`;
}

export function campaignsPath(
  _organizationSlug: string,
  linkId: string,
): string {
  return `/api/v1/links/${linkId}/invitation-campaigns`;
}

export function campaignPath(
  _organizationSlug: string,
  linkId: string,
  campaignId: string,
): string {
  return `/api/v1/links/${linkId}/invitation-campaigns/${campaignId}`;
}

export function inviteTemplatesPath(
  _organizationSlug: string,
  opts?: { withContent?: boolean | undefined },
): string {
  const base = `/api/v1/link-invitation-templates`;
  return opts?.withContent ? `${base}?content=true` : base;
}

export function inviteTemplatePath(
  _organizationSlug: string,
  templateId: string,
): string {
  return `/api/v1/link-invitation-templates/${templateId}`;
}

export function viewerInvitationsPath(
  _organizationSlug: string,
  viewerId: string,
): string {
  return `/api/v1/viewers/${viewerId}/invitations`;
}
