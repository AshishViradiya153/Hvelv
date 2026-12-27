/** Caps recursive tree walks: the DB forbids only self-parenting, so a corrupt cycle must terminate. */
export const MAX_TREE_DEPTH = 64;
