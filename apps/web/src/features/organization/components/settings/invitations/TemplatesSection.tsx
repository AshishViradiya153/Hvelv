/* @license Enterprise */

"use client";

import { useCallback, useMemo, useState } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { Badge } from "@hvelv/ui/components/badge";
import { Button } from "@hvelv/ui/components/button";
import { TableColumnHeader } from "@hvelv/ui/components/dataTable/columnHeader";
import { DataTable } from "@hvelv/ui/components/dataTable/tableCore";
import { TableToolbar } from "@hvelv/ui/components/dataTable/toolbar";
import { Mail, Star, Trash2 } from "@hvelv/ui/components/icons";
import { EditIcon } from "@hvelv/ui/components/icons/EditIcon";
import { useDataTable } from "@hvelv/ui/hooks/useDataTable";
import type { ColumnDef } from "@hvelv/ui/types/dataTable";

import { DataTableErrorBanner } from "@/components/common/dataTableStatus";
import { DeleteDialog } from "@/components/common/DeleteDialog";
import { FormattedDateTime } from "@/components/common/FormattedDateTime";
import { TableEmptyState } from "@/components/common/tableEmptyState";
import { lockIcon } from "@/features/billing";
import { linkTypeLabel } from "@/features/sharing";
import { deleteInviteTemplate } from "@/lib/actions/inviteTemplate";
import type { InviteTemplateMeta } from "@/lib/types/inviteTemplate";

import { CreateTrigger } from "./CreateTemplateButton";
import { TemplateDialog } from "./TemplateDialog";

interface Props {
  organizationId: string;
  organizationSlug: string;
  organizationName?: string | undefined;
  templates: InviteTemplateMeta[];
  loading: boolean;
  isFetching?: boolean | undefined;
  error?: unknown;
  onRetry?: (() => void) | undefined;
  onCreateClick: () => void;
  locked?: boolean | undefined;
  guard: (onAllow: () => void) => void;
  onEditDialogOpenChange?: ((open: boolean) => void) | undefined;
  onMutate: () => void;
}

export function TemplatesSection({
  organizationId,
  organizationSlug,
  organizationName,
  templates,
  loading,
  isFetching = false,
  error,
  onRetry,
  onCreateClick,
  locked = false,
  guard,
  onEditDialogOpenChange,
  onMutate,
}: Props) {
  const { t } = useLingui();
  const [editingTemplate, setEditingTemplate] =
    useState<InviteTemplateMeta | null>(null);
  const [deletingTemplate, setDeletingTemplate] =
    useState<InviteTemplateMeta | null>(null);

  const linkTypeLabels = useMemo(
    () => ({
      all: t`All link types`,
      document: t`Documents`,
      dataroom: t`Data rooms`,
      fileRequest: t`File requests`,
    }),
    [t],
  );

  const openEdit = useCallback(
    (template: InviteTemplateMeta) => {
      guard(() => {
        setEditingTemplate(template);
        onEditDialogOpenChange?.(true);
      });
    },
    [guard, onEditDialogOpenChange],
  );

  const columns = useMemo<ColumnDef<InviteTemplateMeta>[]>(
    () => [
      {
        id: "name",
        accessorKey: "name",
        size: 200,
        minSize: 160,
        maxSize: 280,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Name`} />
        ),
        cell: ({ row }) => (
          <span className="text-foreground font-medium">
            {row.original.name}
          </span>
        ),
        enableColumnFilter: true,
        meta: {
          label: t`Name`,
          variant: "text" as const,
          placeholder: t`Search templates...`,
        },
      },
      {
        id: "linkTypeContext",
        accessorKey: "linkTypeContext",
        size: 140,
        minSize: 120,
        maxSize: 180,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Link type`} />
        ),
        cell: ({ row }) => (
          <Badge variant="outline">
            {linkTypeLabel(row.original.linkTypeContext, linkTypeLabels)}
          </Badge>
        ),
        enableSorting: false,
      },
      {
        id: "isDefault",
        accessorKey: "isDefault",
        size: 100,
        minSize: 90,
        maxSize: 120,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Default`} />
        ),
        cell: ({ row }) =>
          row.original.isDefault ? (
            <div className="flex items-center gap-1.5">
              <Star className="text-primary h-4 w-4 fill-current" />
              <span className="text-muted-foreground text-sm">
                <Trans>Default</Trans>
              </span>
            </div>
          ) : (
            <span className="text-muted-foreground text-sm">-</span>
          ),
        enableSorting: true,
      },
      {
        id: "updatedAt",
        accessorKey: "updatedAt",
        size: 150,
        minSize: 130,
        maxSize: 180,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Updated`} />
        ),
        cell: ({ row }) => (
          <FormattedDateTime
            date={row.original.updatedAt}
            className="text-muted-foreground text-sm"
          />
        ),
      },
      {
        id: "actions",
        meta: { align: "right" },
        size: 88,
        minSize: 88,
        maxSize: 88,
        header: () => <span className="sr-only">{t`Actions`}</span>,
        cell: ({ row }) => {
          const template = row.original;
          return (
            <div className="flex w-full justify-end">
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  tooltip={t`Edit`}
                  onClick={() => openEdit(template)}
                  icon={lockIcon(locked, <EditIcon className="h-4 w-4" />)}
                />
                <Button
                  variant="ghost-destructive"
                  size="icon"
                  className="h-8 w-8"
                  tooltip={t`Delete`}
                  onClick={() => guard(() => setDeletingTemplate(template))}
                  icon={lockIcon(locked, <Trash2 className="h-4 w-4" />)}
                />
              </div>
            </div>
          );
        },
        enableSorting: false,
        enableHiding: false,
      },
    ],
    [guard, linkTypeLabels, locked, openEdit, t],
  );

  const { table } = useDataTable({
    data: templates,
    columns,
    pageCount: 1,
    manualSorting: false,
    manualFiltering: false,
    initialState: {
      pagination: {
        pageIndex: 0,
        pageSize: 10000,
      },
      sorting: [{ id: "isDefault", desc: true }],
      columnPinning: { start: [], end: ["actions"] },
    },
    queryKeys: {
      sort: "invitationTemplatesSort",
    },
  });

  const deletingTemplateName = deletingTemplate?.name;
  const deleteDescription = deletingTemplateName
    ? t`Delete "${deletingTemplateName}"? Existing sent invitations are not affected.`
    : t`Delete this template?`;

  const hasActiveFilters =
    table.state.columnFilters.length > 0 || Boolean(table.state.globalFilter);

  return (
    <>
      <div className="space-y-4">
        <div>
          <h3 className="text-base font-medium">
            <Trans>Message templates</Trans>
          </h3>
          <p className="text-muted-foreground mt-1 text-xs">
            <Trans>
              Saved subject and message copy for the send dialog. The default
              template is applied automatically when it matches the link type.
            </Trans>
          </p>
        </div>

        {error ? (
          <DataTableErrorBanner
            error={error}
            hasRows={templates.length > 0}
            fallback={t`Templates could not be loaded.`}
            onRetry={onRetry}
          />
        ) : null}
        <DataTable
          table={table}
          aria-busy={loading || isFetching || undefined}
          isLoading={loading}
          emptyState={
            error ? null : (
              <TableEmptyState
                icon={Mail}
                title={
                  hasActiveFilters ? (
                    <Trans>No templates match your filters</Trans>
                  ) : (
                    <Trans>No templates yet</Trans>
                  )
                }
                description={
                  hasActiveFilters ? (
                    <Trans>Try adjusting your search terms.</Trans>
                  ) : (
                    <Trans>
                      Create a template to speed up sending links via email with
                      consistent messaging.
                    </Trans>
                  )
                }
                actions={
                  hasActiveFilters ? undefined : (
                    <CreateTrigger onClick={onCreateClick} locked={locked} />
                  )
                }
              />
            )
          }
        >
          <TableToolbar table={table} disabled={loading} />
          {loading ? (
            <span role="status" className="sr-only">
              {t`Loading templates…`}
            </span>
          ) : null}
        </DataTable>
      </div>

      <TemplateDialog
        open={Boolean(editingTemplate)}
        onOpenChange={(open) => {
          if (!open) {
            setEditingTemplate(null);
            onEditDialogOpenChange?.(false);
          }
        }}
        organizationId={organizationId}
        organizationSlug={organizationSlug}
        organizationName={organizationName}
        template={editingTemplate}
        onSaved={() => {
          setEditingTemplate(null);
          onEditDialogOpenChange?.(false);
          onMutate();
        }}
      />

      <DeleteDialog
        isOpen={Boolean(deletingTemplate)}
        onClose={() => setDeletingTemplate(null)}
        title={t`Delete template`}
        description={deleteDescription}
        confirmWord={t`delete`}
        confirmLabel={t`Delete template`}
        onConfirm={async () => {
          if (!deletingTemplate) {
            return { success: false, error: t`No template selected` };
          }
          const result = await deleteInviteTemplate({
            id: deletingTemplate.id,
            organizationId,
          });
          if (!result.success) {
            return { success: false, error: result.error };
          }
          toast.success(t`Template deleted`);
          onMutate();
          return { success: true };
        }}
      />
    </>
  );
}
