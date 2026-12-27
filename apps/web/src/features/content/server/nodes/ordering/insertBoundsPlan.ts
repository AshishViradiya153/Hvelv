/** The key window a new sibling is generated into. */
export type InsertBounds = {
  lo: string | null;
  hi: string | null;
};

/** Turns the bounds query's index seeks into the insertion window: after the
 *  last sibling when there is no section, else up to the section (or the next
 *  one when targeting a section). */
export function resolveInsertBounds(row: {
  lastPosition: string | null;
  sectionPosition: string | null;
  positionBeforeSection: string | null;
}): InsertBounds {
  return {
    lo:
      row.sectionPosition === null
        ? row.lastPosition
        : row.positionBeforeSection,
    hi: row.sectionPosition,
  };
}
