import { createContext } from "react";

import type { ContentDialogsController } from "./types";

export const ContentDialogsContext =
  createContext<ContentDialogsController | null>(null);
