"use client";

import { ViewerCell } from "@/features/analytics";
import {
  docAddedByProps,
  type DocumentAddedByRow,
} from "@/lib/utils/documentAddedByDisplay";

export function DocumentAddedByViewerCell({
  doc,
  align = "center",
}: {
  doc: DocumentAddedByRow;
  align?: "left" | "center" | undefined;
}) {
  const props = docAddedByProps(doc);
  return (
    <ViewerCell
      viewerName={props.viewerName}
      viewerEmail={props.viewerEmail}
      viewerId={props.viewerId}
      image={props.image}
      actorType={props.actorType}
      align={align}
    />
  );
}
