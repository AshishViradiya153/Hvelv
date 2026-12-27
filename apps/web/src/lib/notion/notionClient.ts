import "server-only";

import { NotionAPI } from "notion-client";

// Single shared server-side Notion client. No auth token is attached, so only
// publicly published pages can be read; callers must also scope viewer access.
export const notion = new NotionAPI();
