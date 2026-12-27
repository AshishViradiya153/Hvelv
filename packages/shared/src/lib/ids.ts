import { z } from "zod";

/** Branded entity ids, created at trust boundaries only: `parse*Id` for untrusted input,
 * `as*Id` for trusted values (DB rows, session). */
type Brand<B extends string> = string & { readonly __brand: B };

export type OrganizationId = Brand<"OrganizationId">;
export type UserId = Brand<"UserId">;
export type SessionId = Brand<"SessionId">;
export type MemberId = Brand<"MemberId">;
export type DocumentId = Brand<"DocumentId">;
export type LinkId = Brand<"LinkId">;
export type DataroomId = Brand<"DataroomId">;
export type FolderId = Brand<"FolderId">;
export type NodeId = Brand<"NodeId">;

const MAX_ID_LENGTH = 255;

function parseId<B extends string>(value: string): Brand<B> | null {
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_ID_LENGTH) return null;
  return trimmed as Brand<B>;
}

function asId<B extends string>(value: string, label: string): Brand<B> {
  const parsed = parseId<B>(value);
  if (parsed === null) throw new Error(`Invalid ${label} id`);
  return parsed;
}

export function parseOrganizationId(value: string): OrganizationId | null {
  return parseId<"OrganizationId">(value);
}

export function parseUserId(value: string): UserId | null {
  return parseId<"UserId">(value);
}
export function parseSessionId(value: string): SessionId | null {
  return parseId<"SessionId">(value);
}
export function parseMemberId(value: string): MemberId | null {
  return parseId<"MemberId">(value);
}
export function parseDocumentId(value: string): DocumentId | null {
  return parseId<"DocumentId">(value);
}
export function parseLinkId(value: string): LinkId | null {
  return parseId<"LinkId">(value);
}
export function parseDataroomId(value: string): DataroomId | null {
  return parseId<"DataroomId">(value);
}
export function parseFolderId(value: string): FolderId | null {
  return parseId<"FolderId">(value);
}
export function parseNodeId(value: string): NodeId | null {
  return parseId<"NodeId">(value);
}

/** Brand a trusted value (DB row, session token); throws when malformed. */
export function asOrganizationId(value: string): OrganizationId {
  return asId<"OrganizationId">(value, "organization");
}
export function asUserId(value: string): UserId {
  return asId<"UserId">(value, "user");
}
export function asSessionId(value: string): SessionId {
  return asId<"SessionId">(value, "session");
}
export function asMemberId(value: string): MemberId {
  return asId<"MemberId">(value, "member");
}
export function asDocumentId(value: string): DocumentId {
  return asId<"DocumentId">(value, "document");
}
export function asLinkId(value: string): LinkId {
  return asId<"LinkId">(value, "link");
}
export function asDataroomId(value: string): DataroomId {
  return asId<"DataroomId">(value, "dataroom");
}
function brandedSchema<B extends string>(
  parse: (value: string) => Brand<B> | null,
  label: string,
) {
  return z.string().transform((value, ctx) => {
    const parsed = parse(value);
    if (parsed === null) {
      ctx.addIssue({ code: "custom", message: `Invalid ${label} id` });
      return z.NEVER;
    }
    return parsed;
  });
}

export const organizationIdSchema = brandedSchema(
  parseOrganizationId,
  "organization",
);
export const userIdSchema = brandedSchema(parseUserId, "user");
export const sessionIdSchema = brandedSchema(parseSessionId, "session");
export const memberIdSchema = brandedSchema(parseMemberId, "member");
export const documentIdSchema = brandedSchema(parseDocumentId, "document");
export const linkIdSchema = brandedSchema(parseLinkId, "link");
export const dataroomIdSchema = brandedSchema(parseDataroomId, "dataroom");
export const folderIdSchema = brandedSchema(parseFolderId, "folder");
export const nodeIdSchema = brandedSchema(parseNodeId, "node");
