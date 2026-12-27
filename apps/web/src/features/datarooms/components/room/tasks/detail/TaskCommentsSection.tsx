"use client";

import { useCallback, useMemo, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { initials } from "@hvelv/shared/lib/initials";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@hvelv/ui/components/avatar";
import { Button } from "@hvelv/ui/components/button";
import { CommentComposer } from "@hvelv/ui/components/commentComposer";
import { MoreHorizontal, Trash2 } from "@hvelv/ui/components/icons";
import { EditIcon } from "@hvelv/ui/components/icons/EditIcon";
import { Skeleton } from "@hvelv/ui/components/skeleton";
import { TimestampInfo } from "@hvelv/ui/components/timestampInfo";
import { cn } from "@hvelv/ui/lib/utils";

import { ConfirmAlertDialog } from "@/components/common/ConfirmAlertDialog";
import { DropdownSelect } from "@/components/common/forms/DropdownSelect";
import { useCurrentUser } from "@/features/auth";
import useTaskComments, {
  type CommentsState,
  type TaskComment,
} from "@/features/datarooms/hooks/tasks/useTaskComments";
import {
  deleteBoardItemComment,
  updateBoardItemComment,
} from "@/lib/actions/board";
import { setKeyData } from "@/lib/query/invalidation";
import { sanitizeRichTextHtml } from "@/lib/utils/sanitizeRichTextHtml";

function isCommentEdited(createdAt: string, updatedAt: string): boolean {
  const createdMs = Date.parse(createdAt);
  const updatedMs = Date.parse(updatedAt);
  if (Number.isNaN(createdMs) || Number.isNaN(updatedMs)) {
    return updatedAt !== createdAt;
  }
  return updatedMs - createdMs > 1000;
}

export function TaskCommentsSection({
  organizationSlug,
  organizationId,
  dataroomId,
  itemId,
  disabled,
  hideHeader = false,
  onCommentsChanged,
}: {
  organizationSlug: string;
  organizationId: string;
  dataroomId: string;
  itemId: string | null;
  disabled?: boolean | undefined;
  hideHeader?: boolean | undefined;
  onCommentsChanged?: (() => void) | undefined;
}) {
  const { t } = useLingui();
  const { data: currentUser } = useCurrentUser();
  const [editCommentId, setEditCommentId] = useState<string | null>(null);
  const [deleteCommentId, setDeleteCommentId] = useState<string | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const { comments, isPending, key } = useTaskComments({
    organizationSlug,
    organizationId,
    dataroomId,
    itemId,
    enabled: Boolean(itemId),
  });

  const patchComments = useCallback(
    (updater: (current?: CommentsState) => CommentsState) => {
      if (!key) return;
      void setKeyData(key, updater);
    },
    [key],
  );

  const rows = useMemo(
    (): Array<TaskComment & { safeBody: string }> =>
      comments.map((c) => ({
        ...c,
        safeBody: sanitizeRichTextHtml(c.body),
      })),
    [comments],
  );

  const handleDelete = useCallback(async () => {
    if (!deleteCommentId || isDeleting) return;

    setIsDeleting(true);
    try {
      const result = await deleteBoardItemComment({
        commentId: deleteCommentId,
        dataRoomId: dataroomId,
        organizationId,
      });
      if (!result.success) {
        toast.error(t`Failed to delete comment`, {
          description: result.error || t`An error occurred`,
        });
        return;
      }

      void patchComments((current) => ({
        comments: (current?.comments ?? []).filter(
          (c) => c.id !== deleteCommentId,
        ),
      }));
      onCommentsChanged?.();
      setDeleteCommentId(null);
    } finally {
      setIsDeleting(false);
    }
  }, [
    deleteCommentId,
    dataroomId,
    isDeleting,
    patchComments,
    onCommentsChanged,
    organizationId,
    t,
  ]);

  if (!itemId) return null;

  return (
    <div className={cn("space-y-2", disabled && "opacity-60")}>
      <ConfirmAlertDialog
        open={deleteCommentId !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteCommentId(null);
        }}
        title={t`Delete comment?`}
        description={t`This comment will be permanently deleted.`}
        onConfirm={() => void handleDelete()}
        confirmLabel={t`Delete`}
        destructive
      />

      {!hideHeader ? (
        <h3 className="text-sm font-medium">{t`Comments`}</h3>
      ) : null}

      {isPending ? (
        <div className="space-y-3">
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="flex gap-2">
              <Skeleton className="size-8 rounded-full" />
              <div className="flex-1 space-y-2">
                <div className="flex items-baseline gap-2">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-3 w-20" />
                </div>
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-5/6" />
              </div>
            </div>
          ))}
        </div>
      ) : rows.length === 0 ? (
        <p className="text-muted-foreground text-xs">{t`No comments yet.`}</p>
      ) : (
        <div className="space-y-3">
          {rows.map((c) => {
            const name =
              c.user?.name?.trim() || c.user?.email || t`Deleted user`;
            const fallback = initials(name, c.user?.email ?? "");
            const isOwner = Boolean(
              currentUser?.id && c.userId === currentUser.id,
            );
            const isEditing = editCommentId === c.id;
            const isEdited = isCommentEdited(c.createdAt, c.updatedAt);

            return (
              <div key={c.id} className="flex gap-3">
                <Avatar className="size-8">
                  {c.user?.image ? <AvatarImage src={c.user.image} /> : null}
                  <AvatarFallback className="text-xs">
                    {fallback}
                  </AvatarFallback>
                </Avatar>

                <div className="min-w-0 flex-1">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2">
                        <div className="truncate text-sm font-medium">
                          {name}
                        </div>
                        <TimestampInfo
                          utcTimestamp={c.createdAt}
                          className="text-muted-foreground"
                          underline={false}
                        />
                        {isEdited ? (
                          <span className="text-muted-foreground text-xs">
                            {t`(edited)`}
                          </span>
                        ) : null}
                      </div>

                      {isEditing ? (
                        <div className="mt-2 space-y-2">
                          <CommentComposer
                            key={c.id}
                            initialHtml={c.body}
                            autoFocus
                            disabled={disabled}
                            isSubmitting={isSavingEdit}
                            placeholder={t`Edit comment…`}
                            submitAriaLabel={t`Save comment`}
                            editorAriaLabel={t`Edit comment`}
                            onSubmit={async (html) => {
                              setIsSavingEdit(true);
                              try {
                                const result = await updateBoardItemComment({
                                  commentId: c.id,
                                  dataRoomId: dataroomId,
                                  organizationId,
                                  body: html,
                                });

                                if (!result.success) {
                                  toast.error(t`Failed to update comment`, {
                                    description:
                                      result.error || t`An error occurred`,
                                  });
                                  return false;
                                }
                                const updated = result.data;

                                void patchComments((current) => ({
                                  comments: (current?.comments ?? []).map(
                                    (x) =>
                                      x.id === c.id
                                        ? {
                                            ...x,
                                            body: updated.body,
                                            updatedAt: updated.updatedAt,
                                          }
                                        : x,
                                  ),
                                }));

                                setEditCommentId(null);
                                return true;
                              } finally {
                                setIsSavingEdit(false);
                              }
                            }}
                            className="border-0 px-0 py-0"
                          />

                          <div className="flex justify-end gap-2">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => setEditCommentId(null)}
                              text={t`Cancel`}
                            />
                          </div>
                        </div>
                      ) : (
                        <div
                          className={cn(
                            "max-w-none text-sm",
                            "[&_p]:my-1 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0",
                            "[&_ul]:my-1 [&_ul]:list-outside [&_ul]:list-disc [&_ul]:pl-5",
                            "[&_ol]:my-1 [&_ol]:list-outside [&_ol]:list-decimal [&_ol]:pl-5",
                            "[&_li]:marker:text-foreground [&_li]:my-0.5",
                            "[&_a]:text-primary [&_a]:underline",
                          )}
                          dangerouslySetInnerHTML={{ __html: c.safeBody }}
                        />
                      )}
                    </div>

                    {isOwner ? (
                      <div className="shrink-0">
                        <DropdownSelect
                          value={null}
                          placeholder={t`Comment actions`}
                          showSearch={false}
                          showChevron={false}
                          contentAlign="end"
                          menuLabel={t`Actions`}
                          preventMenuCloseAutoFocus
                          disabled={disabled || isSavingEdit || isDeleting}
                          triggerClassName="!h-7 !w-7 shrink-0 !p-0 gap-0 border-0 shadow-none data-[state=open]:bg-accent data-[state=open]:text-accent-foreground [&_svg]:!size-3.5"
                          renderTrigger={() => (
                            <MoreHorizontal className="size-3.5" aria-hidden />
                          )}
                          options={[
                            {
                              value: "edit",
                              label: t`Edit`,
                              icon: <EditIcon className="h-4 w-4" />,
                            },
                            {
                              type: "separator" as const,
                              id: "comment-actions-sep",
                            },
                            {
                              value: "delete",
                              label: t`Delete`,
                              icon: <Trash2 className="h-4 w-4" />,
                              destructive: true,
                              itemVariant: "destructive" as const,
                            },
                          ]}
                          onValueChange={(value) => {
                            if (value === "edit") setEditCommentId(c.id);
                            if (value === "delete") setDeleteCommentId(c.id);
                          }}
                        />
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
