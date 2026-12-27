export type DocumentVisibilityInput = {
  /** Every active placement of the document is PERSONAL. */
  personalOnly: boolean;
  /** The actor holds their own active PERSONAL placement of the document. */
  personalOwned: boolean;
  ownerId: string | null;
  userId: string;
  scope: "ALL" | "SHARED";
  /** The document has an active LIBRARY placement. */
  inLibrary: boolean;
  /** The document is in a dataroom the actor can access. */
  linkedRoom: boolean;
};

/** The document-visibility rule shared by isDocumentAccessible and its batch
 *  form: callers load the placement facts, this keeps the exact decision. */
export function isDocumentVisibleToActor(
  input: DocumentVisibilityInput,
): boolean {
  if (input.personalOnly) return input.personalOwned;
  if (input.ownerId === input.userId) return true;
  if (input.scope === "ALL") return true;
  return input.inLibrary || input.linkedRoom;
}
