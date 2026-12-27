import "server-only";

import { db } from "@hvelv/db";

import { decText } from "@/lib/crypto/encrypt";
import { roomInOrg } from "@/lib/db/tenancy";

export interface RoomQuestionDetail {
  id: string;
  question: string;
  status: "OPEN" | "IN_PROGRESS" | "ANSWERED" | "CLOSED";
  priority: "LOW" | "NORMAL" | "HIGH" | "URGENT";
  isPublished: boolean;
  createdAt: Date;
  updatedAt: Date;
  answeredAt: Date | null;
  closedAt: Date | null;
  viewer: {
    id: string;
    email: string;
  } | null;
  user: {
    id: string;
    name: string | null;
    email: string;
  } | null;
  assignedTo: {
    id: string;
    name: string | null;
    email: string;
  } | null;
  document: {
    id: string;
    name: string;
  } | null;
  folder: {
    id: string;
    name: string;
  } | null;
  answers: Array<{
    id: string;
    answer: string;
    status: string;
    createdAt: Date;
    publishedAt: Date | null;
    user: {
      id: string;
      name: string | null;
      email: string;
    } | null;
  }>;
}

interface RoomQuestionOptions {
  dataroomId: string;
  questionId: string;
  organizationId: string;
}

export async function getRoomQuestion(
  params: RoomQuestionOptions,
): Promise<RoomQuestionDetail | null> {
  const { dataroomId, questionId, organizationId } = params;

  const question = await db.query.dataRoomQuestion.findFirst({
    columns: {
      id: true,
      question: true,
      status: true,
      priority: true,
      isPublished: true,
      createdAt: true,
      updatedAt: true,
      answeredAt: true,
      closedAt: true,
    },
    where: {
      id: questionId,
      dataRoomId: dataroomId,
      RAW: () => roomInOrg(dataroomId, organizationId),
    },
    with: {
      Viewer: { columns: { id: true, email: true } },
      User_userId: { columns: { id: true, name: true, email: true } },
      User_assignedToId: { columns: { id: true, name: true, email: true } },
      document: { columns: { id: true, name: true } },
      node: { columns: { id: true, name: true } },
      dataRoomAnswers: {
        columns: {
          id: true,
          answer: true,
          status: true,
          createdAt: true,
          publishedAt: true,
        },
        with: {
          User: { columns: { id: true, name: true, email: true } },
        },
        orderBy: { createdAt: "asc", id: "asc" },
      },
    },
  });

  if (!question) {
    return null;
  }

  return {
    id: question.id,
    question: decText(question.question),
    status: question.status,
    priority: question.priority,
    isPublished: question.isPublished,
    createdAt: question.createdAt,
    updatedAt: question.updatedAt,
    answeredAt: question.answeredAt,
    closedAt: question.closedAt,
    viewer: question.Viewer
      ? { id: question.Viewer.id, email: question.Viewer.email }
      : null,
    user: question.User_userId
      ? {
          id: question.User_userId.id,
          name: question.User_userId.name,
          email: question.User_userId.email,
        }
      : null,
    assignedTo: question.User_assignedToId
      ? {
          id: question.User_assignedToId.id,
          name: question.User_assignedToId.name,
          email: question.User_assignedToId.email,
        }
      : null,
    document: question.document
      ? { id: question.document.id, name: question.document.name }
      : null,
    // Relation is `node`; DTO stays `folder` for the Q&A UI.
    folder: question.node
      ? {
          id: question.node.id,
          name: question.node.name,
        }
      : null,
    answers: question.dataRoomAnswers.map((a) => ({
      id: a.id,
      answer: decText(a.answer),
      status: a.status,
      createdAt: a.createdAt,
      publishedAt: a.publishedAt,
      user: a.User
        ? { id: a.User.id, name: a.User.name, email: a.User.email }
        : null,
    })),
  };
}
