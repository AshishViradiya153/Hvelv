import { msg } from "@lingui/core/macro";
import { z } from "zod";

import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { TASK_SECTION_NONE } from "@/features/datarooms/lib";
import {
  BOARD_ITEM_STATUSES,
  type BoardItemStatus,
} from "@/features/datarooms/schemas/board";

export type TaskValues = {
  title: string;
  description?: string | undefined;
  status: BoardItemStatus;
  assigneeIds: string[];
  startAt?: string | undefined;
  dueAt?: string | undefined;
  sectionId: string;
};

const titleRequired = msg`Title is required`;
const titleTooLong = msg`Title is too long`;
const descriptionTooLong = msg`Description is too long`;
const dueAfterStart = msg`Due date must be on or after the start date`;

export function createTaskSchema(translate: MsgTr) {
  return z
    .object({
      title: z
        .string()
        .trim()
        .min(1, { error: translate(titleRequired) })
        .max(500, { error: translate(titleTooLong) }),
      description: z
        .string()
        .max(5000, { error: translate(descriptionTooLong) })
        .optional(),
      status: z.enum(BOARD_ITEM_STATUSES),
      assigneeIds: z.array(z.string()).default([]),
      startAt: z.iso.datetime().optional(),
      dueAt: z.iso.datetime().optional(),
      sectionId: z.string(),
    })
    .superRefine((data, ctx) => {
      if (!data.startAt || !data.dueAt) return;
      const start = new Date(data.startAt);
      const due = new Date(data.dueAt);
      if (
        !Number.isNaN(start.getTime()) &&
        !Number.isNaN(due.getTime()) &&
        due < start
      ) {
        ctx.addIssue({
          code: "custom",
          message: translate(dueAfterStart),
          path: ["dueAt"],
        });
      }
    });
}

export const createTaskDefaultValues: TaskValues = {
  title: "",
  description: "",
  status: "OPEN",
  assigneeIds: [],
  sectionId: TASK_SECTION_NONE,
};
