import { sql } from "drizzle-orm";
import {
  boolean,
  foreignKey,
  index,
  pgTable,
  text,
  uuid,
} from "drizzle-orm/pg-core";

import { createId, utcTimestamp } from "./_shared.js";
import { User } from "./auth.js";
import { dataRoom } from "./dataroom.js";
import { document } from "./document.js";
import { AnswerStatus, QuestionPriority, QuestionStatus } from "./enums.js";
import { Link } from "./link.js";
import { node } from "./node.js";
import { Viewer } from "./view.js";

export const dataRoomQuestion = pgTable(
  "dataRoomQuestion",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    dataRoomId: uuid().notNull(),
    question: text().notNull(),
    documentId: uuid(),
    nodeId: uuid(),
    viewerId: uuid(),
    userId: uuid(),
    linkId: uuid(),
    status: QuestionStatus().default("OPEN").notNull(),
    priority: QuestionPriority().default("NORMAL").notNull(),
    isPublished: boolean().default(false).notNull(),
    publishedAt: utcTimestamp(),
    publishedById: uuid(),
    assignedToId: uuid(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: utcTimestamp()
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),
    answeredAt: utcTimestamp(),
    closedAt: utcTimestamp(),
  },
  (table) => [
    index("dataRoomQuestion_assignedToId_idx").using(
      "btree",
      table.assignedToId.asc().nullsLast(),
    ),
    index("dataRoomQuestion_dataRoomId_isPublished_createdAt_id_idx").using(
      "btree",
      table.dataRoomId.asc().nullsLast(),
      table.isPublished.asc().nullsLast(),
      table.createdAt.desc().nullsFirst(),
      table.id.desc().nullsFirst(),
    ),
    index("dataRoomQuestion_dataRoomId_priority_id_idx").using(
      "btree",
      table.dataRoomId.asc().nullsLast(),
      table.priority.asc().nullsLast(),
      table.id.desc().nullsFirst(),
    ),
    index("dataRoomQuestion_dataRoomId_question_id_idx").using(
      "btree",
      table.dataRoomId.asc().nullsLast(),
      table.question.asc().nullsLast(),
      table.id.desc().nullsFirst(),
    ),
    index("dataRoomQuestion_dataRoomId_status_createdAt_idx").using(
      "btree",
      table.dataRoomId.asc().nullsLast(),
      table.status.asc().nullsLast(),
      table.createdAt.desc().nullsFirst(),
    ),
    index("dataRoomQuestion_documentId_idx").using(
      "btree",
      table.documentId.asc().nullsLast(),
    ),
    index("dataRoomQuestion_nodeId_idx").using(
      "btree",
      table.nodeId.asc().nullsLast(),
    ),
    index("dataRoomQuestion_linkId_idx").using(
      "btree",
      table.linkId.asc().nullsLast(),
    ),
    index("dataRoomQuestion_userId_idx").using(
      "btree",
      table.userId.asc().nullsLast(),
    ),
    index("dataRoomQuestion_viewerId_idx").using(
      "btree",
      table.viewerId.asc().nullsLast(),
    ),
    index("dataRoomQuestion_publishedById_idx").using(
      "btree",
      table.publishedById.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.assignedToId],
      foreignColumns: [User.id],
      name: "dataRoomQuestion_assignedToId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [table.dataRoomId],
      foreignColumns: [dataRoom.id],
      name: "dataRoomQuestion_dataRoomId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.documentId],
      foreignColumns: [document.id],
      name: "dataRoomQuestion_documentId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [table.nodeId],
      foreignColumns: [node.id],
      name: "dataRoomQuestion_nodeId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [table.publishedById],
      foreignColumns: [User.id],
      name: "dataRoomQuestion_publishedById_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [table.userId],
      foreignColumns: [User.id],
      name: "dataRoomQuestion_userId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [table.viewerId],
      foreignColumns: [Viewer.id],
      name: "dataRoomQuestion_viewerId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [table.linkId],
      foreignColumns: [Link.id],
      name: "dataRoomQuestion_linkId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
  ],
);

export const dataRoomAnswer = pgTable(
  "dataRoomAnswer",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    questionId: uuid().notNull(),
    answer: text().notNull(),
    userId: uuid(),
    status: AnswerStatus().default("DRAFT").notNull(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: utcTimestamp()
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),
    publishedAt: utcTimestamp(),
  },
  (table) => [
    index("dataRoomAnswer_questionId_status_createdAt_idx").using(
      "btree",
      table.questionId.asc().nullsLast(),
      table.status.asc().nullsLast(),
      table.createdAt.asc().nullsLast(),
    ),
    index("dataRoomAnswer_userId_idx").using(
      "btree",
      table.userId.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.questionId],
      foreignColumns: [dataRoomQuestion.id],
      name: "dataRoomAnswer_questionId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.userId],
      foreignColumns: [User.id],
      name: "dataRoomAnswer_userId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
  ],
);
