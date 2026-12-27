/* @license Enterprise */

"use client";

import { useCallback, useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Trans, useLingui } from "@lingui/react/macro";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import { Button } from "@hvelv/ui/components/button";
import {
  TableActionBar,
  TableActionBarAction,
  TableActionBarSelection,
} from "@hvelv/ui/components/dataTable/actionBar";
import { TableColumnHeader } from "@hvelv/ui/components/dataTable/columnHeader";
import { createSelectColumn } from "@hvelv/ui/components/dataTable/selectColumn";
import { DataTable } from "@hvelv/ui/components/dataTable/tableCore";
import { TableToolbar } from "@hvelv/ui/components/dataTable/toolbar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogSection,
  DialogTitle,
} from "@hvelv/ui/components/dialog";
import { Form } from "@hvelv/ui/components/form";
import { Trash2 } from "@hvelv/ui/components/icons";
import { EditIcon } from "@hvelv/ui/components/icons/EditIcon";
import { useDataTable } from "@hvelv/ui/hooks/useDataTable";
import type { ColumnDef } from "@hvelv/ui/types/dataTable";

import { WatermarkConfigsEmpty } from "@/components/common/dataTableEmptyStates";
import { DataTableErrorBanner } from "@/components/common/dataTableStatus";
import { DialogConfirmFooter } from "@/components/common/utils/DialogConfirmFooter";
import { lockIcon, type AdvancedGate } from "@/features/billing";
import {
  useWatermarkTable,
  WATERMARK_PAGE_KEY,
  WATERMARK_PER_PAGE_KEY,
  WATERMARK_SORT_KEY,
} from "@/features/content";
import { createdAtColumn, nameColumn, useOrg } from "@/features/organization";
import {
  deleteWatermarkOptimistic,
  deleteWatermarksOptimistic,
  isPendingWatermarkId,
  updateWatermarkOptimistic,
  type WatermarkPreset,
} from "@/features/viewer";
import { WATERMARK } from "@/lib/i18n/globalTerms";
import { voidCallback } from "@/lib/utils/voidCallback";
import {
  watermarkConfigFormDefaults,
  watermarkConfigSchema,
  type WatermarkValues,
} from "@/lib/utils/watermark/watermarkConfigSchemas";

import { WATERMARK_FONT_FAMILIES } from "../../../shared/utils/linkUtils";
import { WatermarkSheetContent } from "../../dialogs/watermark/WatermarkSheetContent";

interface WatermarkConfigsTableProps {
  organizationSlug: string;
  gate: AdvancedGate;
}

export function WatermarkConfigsTable({
  organizationSlug,
  gate: wmGate,
}: WatermarkConfigsTableProps) {
  const { t, i18n } = useLingui();
  const tr = useMemo(() => msgTr(i18n), [i18n]);
  const { organizationId = "" } = useOrg();
  const {
    watermarkConfigs,
    pageCount,
    perPage,
    isPending: isTablePending,
    isFetching,
    error,
    refetch,
  } = useWatermarkTable(organizationSlug);
  const [isPending, setIsPending] = useState(false);
  const [isDeleteOpen, setDeleteOpen] = useState(false);
  const [isBulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [isEditOpen, setEditOpen] = useState(false);
  const [selectedConfig, setSelectedConfig] = useState<WatermarkPreset | null>(
    null,
  );

  const editForm = useForm<WatermarkValues>({
    resolver: zodResolver(watermarkConfigSchema),
    defaultValues: watermarkConfigFormDefaults,
    mode: "onSubmit",
    reValidateMode: "onBlur",
  });

  const handleDeleteClick = useCallback(
    (config: WatermarkPreset) => {
      wmGate.guard(() => {
        setSelectedConfig(config);
        setDeleteOpen(true);
      });
    },
    [wmGate],
  );

  const handleEditClick = useCallback(
    (config: WatermarkPreset) => {
      wmGate.guard(() => {
        setSelectedConfig(config);
        editForm.reset({
          name: config.name,
          text: config.text,
          image: config.image,
          isTiled: config.isTiled,
          position: (
            watermarkConfigSchema.shape.position.options as readonly string[]
          ).includes(config.position)
            ? (config.position as WatermarkValues["position"])
            : "center",
          rotation: config.rotation,
          color: config.color,
          fontSize: config.fontSize,
          opacity: config.opacity,
          fontFamily: WATERMARK_FONT_FAMILIES.includes(
            config.fontFamily as (typeof WATERMARK_FONT_FAMILIES)[number],
          )
            ? (config.fontFamily as WatermarkValues["fontFamily"])
            : "helvetica",
          applyOn: config.applyOn || "both",
        });
        setEditOpen(true);
      });
    },
    [editForm, wmGate],
  );

  const handleEditSubmit = useCallback(
    (data: WatermarkValues) => {
      if (!selectedConfig) return;

      wmGate.guard(
        voidCallback(async () => {
          setIsPending(true);
          try {
            const { sync } = await updateWatermarkOptimistic(
              organizationSlug,
              organizationId,
              selectedConfig.id,
              data,
              selectedConfig,
              tr,
            );

            editForm.reset();
            toast.success(t`${WATERMARK} configuration updated successfully`);
            setEditOpen(false);
            setSelectedConfig(null);

            const result = await sync;
            if (!result.ok) {
              toast.error(result.error);
            }
          } catch (error) {
            console.error("Error updating watermark config:", error);
            editForm.setError("root", {
              message:
                error instanceof Error
                  ? error.message
                  : t`Failed to update ${WATERMARK} config`,
            });
          } finally {
            setIsPending(false);
          }
        }),
      );
    },
    [editForm, organizationSlug, organizationId, selectedConfig, t, tr, wmGate],
  );

  const handleEditClose = () => {
    editForm.reset();
    setEditOpen(false);
    setSelectedConfig(null);
  };

  const columns = useMemo<ColumnDef<WatermarkPreset>[]>(
    () => [
      createSelectColumn<WatermarkPreset>({
        labels: { all: t`Select all`, row: t`Select row` },
      }),
      nameColumn<WatermarkPreset>({
        label: t`Name`,
        placeholder: t`Search name...`,
        cell: (row) => (
          <span className="text-foreground font-medium">
            {row.original.name}
          </span>
        ),
      }),
      {
        id: "text",
        accessorKey: "text",
        size: 250,
        minSize: 200,
        maxSize: 400,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Text`} />
        ),
        cell: ({ row }) => (
          <div className="flex items-center gap-2.5">
            {row.original.image?.url && (
              <div className="border-border bg-muted flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-sm border">
                {/* eslint-disable-next-line @next/next/no-img-element -- tenant-hosted logo URL, not a static asset */}
                <img
                  src={row.original.image.url}
                  alt=""
                  className="h-full w-full object-contain"
                />
              </div>
            )}
            <span className="text-muted-foreground text-sm">
              {row.original.text || (row.original.image?.url ? t`Logo` : t`-`)}
            </span>
          </div>
        ),
        enableColumnFilter: false,
      },
      {
        id: "position",
        accessorKey: "position",
        size: 120,
        minSize: 100,
        maxSize: 150,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Position`} />
        ),
        cell: ({ row }) => (
          <span className="text-muted-foreground text-sm">
            {row.original.position}
          </span>
        ),
      },
      {
        id: "isTiled",
        accessorKey: "isTiled",
        size: 100,
        minSize: 80,
        maxSize: 120,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Tiled / Mosaic`} />
        ),
        cell: ({ row }) => (
          <span className="text-muted-foreground text-sm">
            {row.original.isTiled ? t`Yes` : t`No`}
          </span>
        ),
      },
      {
        id: "links",
        meta: { align: "center" },
        accessorKey: "linkCount",
        size: 100,
        minSize: 80,
        maxSize: 120,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Links`} />
        ),
        cell: ({ row }) => (
          <span className="text-muted-foreground text-sm">
            {row.original.linkCount}
          </span>
        ),
        enableColumnFilter: false,
        enableSorting: true,
      },
      createdAtColumn<WatermarkPreset>({ label: t`Created` }),
      {
        id: "actions",
        meta: { align: "right" },
        size: 60,
        minSize: 60,
        maxSize: 60,
        header: () => <span className="sr-only">{t`Actions`}</span>,
        cell: ({ row }) => {
          const config = row.original;
          const syncing = isPendingWatermarkId(config.id);
          return (
            <div className="flex w-full justify-end gap-1">
              <Button
                variant="ghost"
                size="icon"
                className="data-[state=open]:bg-accent data-[state=open]:text-accent-foreground h-8 w-8"
                tooltip={syncing ? t`Still creating…` : t`Edit`}
                onClick={() => handleEditClick(config)}
                disabled={!wmGate.dataReady || isPending || syncing}
                icon={lockIcon(wmGate.locked, <EditIcon className="h-4 w-4" />)}
              />
              <Button
                variant="ghost-destructive"
                size="icon"
                className="h-8 w-8"
                tooltip={t`Delete`}
                onClick={() => handleDeleteClick(config)}
                disabled={!wmGate.dataReady || isPending}
                icon={lockIcon(wmGate.locked, <Trash2 className="h-4 w-4" />)}
              />
            </div>
          );
        },
        enableSorting: false,
        enableHiding: false,
      },
    ],
    [
      handleDeleteClick,
      handleEditClick,
      isPending,
      t,
      wmGate.dataReady,
      wmGate.locked,
    ],
  );

  const { table } = useDataTable({
    data: watermarkConfigs,
    columns,
    getRowId: (row) => row.id,
    pageCount,
    shallow: false,
    initialState: {
      pagination: {
        pageIndex: 0,
        pageSize: perPage,
      },
      sorting: [{ id: "createdAt", desc: true }],
      columnPinning: { start: [], end: ["actions"] },
    },
    queryKeys: {
      page: WATERMARK_PAGE_KEY,
      perPage: WATERMARK_PER_PAGE_KEY,
      sort: WATERMARK_SORT_KEY,
    },
  });

  const handleBulkDeleteClick = () => {
    const selectedRows = table
      .getFilteredSelectedRowModel()
      .rows.map((row) => row.original);

    if (selectedRows.length === 0) {
      return;
    }

    wmGate.guard(() => setBulkDeleteOpen(true));
  };

  const handleDelete = async (config: WatermarkPreset) => {
    wmGate.guard(
      voidCallback(async () => {
        setIsPending(true);
        try {
          const { sync } = await deleteWatermarkOptimistic(
            organizationSlug,
            organizationId,
            config,
            tr,
          );

          toast.success(t`${WATERMARK} config deleted successfully`);
          setDeleteOpen(false);
          setSelectedConfig(null);
          table.resetRowSelection();

          const result = await sync;
          if (!result.ok) {
            toast.error(result.error);
          }
        } catch (error) {
          console.error("Error deleting watermark config:", error);
          toast.error(t`Failed to delete ${WATERMARK} config`);
        } finally {
          setIsPending(false);
        }
      }),
    );
  };

  const handleBulkDelete = async () => {
    const selectedRows = table
      .getFilteredSelectedRowModel()
      .rows.map((row) => row.original);

    if (selectedRows.length === 0) {
      return;
    }

    wmGate.guard(
      voidCallback(async () => {
        setIsPending(true);
        try {
          const count = selectedRows.length;
          const { ok, failedCount } = await deleteWatermarksOptimistic(
            organizationSlug,
            organizationId,
            selectedRows,
          );

          if (!ok) {
            toast.error(
              t`Failed to delete ${failedCount} ${WATERMARK} config(s)`,
            );
          } else {
            toast.success(
              t`Successfully deleted ${count} ${WATERMARK} config(s)`,
            );
          }

          table.resetRowSelection();
          setBulkDeleteOpen(false);
        } catch (error) {
          console.error("Error bulk deleting watermark configs:", error);
          toast.error(t`Failed to delete ${WATERMARK} configs`);
        } finally {
          setIsPending(false);
        }
      }),
    );
  };

  const selectedCount = table.getFilteredSelectedRowModel().rows.length;
  const configName = selectedConfig?.name ?? "";

  return (
    <>
      {error ? (
        <DataTableErrorBanner
          error={error}
          hasRows={watermarkConfigs.length > 0}
          fallback={t`${WATERMARK} configurations could not be loaded.`}
          onRetry={() => void refetch()}
        />
      ) : null}
      <DataTable
        table={table}
        aria-busy={isTablePending || isFetching || undefined}
        isLoading={isTablePending}
        skeletonRowCount={perPage}
        emptyState={
          error ? null : (
            <WatermarkConfigsEmpty
              hasActiveFilters={
                table.state.columnFilters.length > 0 ||
                Boolean(table.state.globalFilter)
              }
            />
          )
        }
        actionBar={
          selectedCount > 0 ? (
            <TableActionBar table={table}>
              <TableActionBarSelection table={table} />
              <TableActionBarAction
                variant="outline-destructive"
                size="icon"
                tooltip={t`Delete selected ${WATERMARK} configs`}
                onClick={handleBulkDeleteClick}
                disabled={isPending || !wmGate.dataReady}
                icon={lockIcon(wmGate.locked, <Trash2 className="h-4 w-4" />)}
              />
            </TableActionBar>
          ) : undefined
        }
      >
        <TableToolbar table={table} disabled={isTablePending} />
        {isTablePending ? (
          <span role="status" className="sr-only">
            {t`Loading ${WATERMARK} configurations…`}
          </span>
        ) : null}
      </DataTable>

      <Dialog open={isDeleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              <Trans>Delete {WATERMARK} Config</Trans>
            </DialogTitle>
            <DialogDescription className="sr-only">
              <Trans>Confirm deleting {WATERMARK} config</Trans>
            </DialogDescription>
          </DialogHeader>
          <DialogSection>
            <DialogDescription className="text-muted-foreground">
              <Trans>
                Are you sure you want to delete &ldquo;{configName}&rdquo;? This
                action cannot be undone.
              </Trans>
            </DialogDescription>
            <p className="text-muted-foreground mt-2 text-sm">
              <Trans>
                This {WATERMARK} configuration will be removed from your
                organization. Any links using this configuration will continue
                to work with the saved {WATERMARK} settings.
              </Trans>
            </p>
          </DialogSection>
          <DialogConfirmFooter
            onCancel={() => {
              setDeleteOpen(false);
              setSelectedConfig(null);
            }}
            onConfirm={() => {
              if (selectedConfig) void handleDelete(selectedConfig);
            }}
            isBusy={isPending}
            confirmText={t`Delete`}
          />
        </DialogContent>
      </Dialog>

      <Dialog
        open={isBulkDeleteOpen}
        onOpenChange={(open) => {
          if (isPending) return;
          setBulkDeleteOpen(open);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              <Trans>Delete Multiple {WATERMARK} Configs</Trans>
            </DialogTitle>
            <DialogDescription className="sr-only">
              <Trans>Confirm deleting selected {WATERMARK} configs</Trans>
            </DialogDescription>
          </DialogHeader>
          <DialogSection>
            <DialogDescription className="text-muted-foreground">
              <Trans>
                Are you sure you want to delete {selectedCount} {WATERMARK}
                config(s)? This action cannot be undone.
              </Trans>
            </DialogDescription>
            <p className="text-muted-foreground mt-2 text-sm">
              <Trans>
                These {WATERMARK} configurations will be removed from your
                organization. Any links using these configurations will continue
                to work with the saved {WATERMARK} settings.
              </Trans>
            </p>
          </DialogSection>
          <DialogConfirmFooter
            onCancel={() => setBulkDeleteOpen(false)}
            onConfirm={handleBulkDelete}
            isBusy={isPending}
            confirmText={t`Delete`}
          />
        </DialogContent>
      </Dialog>

      <Form {...editForm}>
        <WatermarkSheetContent
          form={editForm}
          isSheetOpen={isEditOpen}
          onClose={handleEditClose}
          onSubmit={editForm.handleSubmit(handleEditSubmit)}
          isPending={isPending}
          mode="edit"
          selectedConfig={selectedConfig}
        />
      </Form>
    </>
  );
}
