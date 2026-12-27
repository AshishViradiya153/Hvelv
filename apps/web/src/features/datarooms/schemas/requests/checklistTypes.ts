import type { BoardItemStatus } from "../board";
import type { RequestStatus, SubmissionStatus } from "./requestStatus";

export type ChecklistAction =
  | { type: "LINK"; linkName: string; linkUrl: string }
  | {
      type: "FILE_DOWNLOAD";
      documentId: string;
      documentName: string;
    }
  | { type: "FILE_UPLOAD"; uploadNodeId: string | null }
  | { type: "NONE" };

export type ChecklistSubmission = {
  id: string;
  documentId: string;
  documentName: string | null;
  status: SubmissionStatus;
  rejectionReason: string | null;
  createdAt: string;
};

export type ChecklistEntry = {
  id: string;
  title: string;
  description: string | null;
  status: BoardItemStatus;
  startAt: string | null;
  dueAt: string | null;
  requestStatus: RequestStatus;
  sectionId: string | null;
  sectionName: string | null;
  orderIndex: string;
  action: ChecklistAction;
  latestSubmission: ChecklistSubmission | null;
};

export type ViewerChecklist = {
  items: ChecklistEntry[];
  requiredTotal: number;
  requiredDone: number;
};
