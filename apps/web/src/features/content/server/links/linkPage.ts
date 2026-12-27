import "server-only";

import type { Link } from "@/features/content/server/links";

interface LinkPageDocument {
  id: string;
  name: string;
  type: string | null;
  contentType: string | null;
  downloadOnly: boolean;
}

interface LinkPageDataroom {
  id: string;
  name: string;
}

export interface LinkPage extends Link {
  enableNotification: boolean | null;
  isArchived: boolean;
  document: LinkPageDocument | null;
  dataroom: LinkPageDataroom | null;
  allowList: string[];
  denyList: string[];
  allowListCount: number;
  denyListCount: number;
}
