import "server-only";

import { z } from "zod";

import {
  safeJsonParse,
  viewerFromAuditMeta,
} from "@/features/analytics/server/utils/analyticsHelpers";
import { displayRoomSessionAction } from "@/features/analytics/shared/audit/auditLogTypes.ts";
import { metaString } from "@/features/analytics/shared/audit/auditMeta";

const metaSchema = z.object({
  isInternal: z.boolean().optional(),
});

const targetsSchema = z.array(
  z.object({
    type: z.string(),
    id: z.string(),
    metadata: z.object({ name: z.string().optional() }).optional(),
  }),
);

type ResolvedTarget = { label: string | null; type: string; id: string };

function resolveTarget(targetsJson: string | null): ResolvedTarget | null {
  const targets = targetsSchema.safeParse(safeJsonParse(targetsJson));
  if (!targets.success || targets.data.length === 0) return null;

  const byType = new Map(targets.data.map((t) => [t.type, t]));
  const link = byType.get("link");
  const target =
    link || Array.from(byType.values()).find((t) => t.type !== "dataroom");
  if (!target) return null;

  const label = (target.metadata?.name || target.id.slice(0, 8) || "").trim();
  return {
    label: label || null,
    type: target.type,
    id: target.id,
  };
}

function nonEmpty(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export type ViewerRow = {
  viewId: string;
  viewerName: string | null;
  viewerEmail: string | null;
  visitedAt: string;
  isInternal: boolean;
  targetName: string | null;
  targetType: string | null;
  targetId: string | null;
  action: string;
};

export function parseViewerRow(log: {
  viewId: string;
  actorName: string | null;
  metadata: string | null;
  targets: string | null;
  visitedAt: string;
  action?: string | null | undefined;
  targetType?: string | null | undefined;
  targetId?: string | null | undefined;
  targetLabel?: string | null | undefined;
  viewerName?: string | null | undefined;
  viewerEmail?: string | null | undefined;
}): ViewerRow | null {
  const viewId = log.viewId;
  if (!viewId) return null;

  const rawMeta = safeJsonParse(log.metadata);
  const meta = metaSchema.safeParse(rawMeta);
  // Pipe labels are the single source of truth; TS derivation is the
  // fallback for rows a pipe build hasn't enriched yet.
  const fromMeta = viewerFromAuditMeta(log.actorName ?? "", rawMeta);
  const viewerName = nonEmpty(log.viewerName) ?? fromMeta.viewerName;
  const viewerEmail = nonEmpty(log.viewerEmail) ?? fromMeta.viewerEmail;

  // Atomic target: pipe triple or derived triple, never a mix of sources.
  const pipeType = nonEmpty(log.targetType);
  const pipeId = nonEmpty(log.targetId);
  const pipeTarget =
    pipeType && pipeId
      ? { type: pipeType, id: pipeId, label: nonEmpty(log.targetLabel) }
      : null;
  const chosenTarget = pipeTarget ?? resolveTarget(log.targets);
  const targetName = chosenTarget?.label ?? null;
  const targetType = chosenTarget?.type ?? null;
  const targetId = chosenTarget?.id ?? null;

  const source =
    rawMeta !== null && typeof rawMeta === "object" && !Array.isArray(rawMeta)
      ? metaString(rawMeta, "source")?.trim()
      : undefined;
  const action = displayRoomSessionAction(
    log.action || "DATAROOM_VIEWED",
    source,
  );

  return {
    viewId,
    viewerName,
    viewerEmail,
    visitedAt: log.visitedAt,
    isInternal: meta.success ? (meta.data.isInternal ?? false) : false,
    targetName,
    targetType,
    targetId,
    action,
  };
}
