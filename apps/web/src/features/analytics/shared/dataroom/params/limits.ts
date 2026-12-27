/** Max matching events one incremental scan window reads; not the API response size. */
export const DELTA_CAP = 2000;

/** Always 1 (views sit below the room); the cap stops corrupt cycles before the statement timeout. */
export const MAX_SESSION_TREE_DEPTH = 8;

export const ANALYTICS_PAGE_SIZE_OPTIONS = [100, 250, 500] as const;

export const ANALYTICS_DEFAULT_PER_PAGE = 100;
export const ANALYTICS_MAX_PER_PAGE = 500;
