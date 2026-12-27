import {
  GridCellKind,
  type CustomCell,
  type CustomRenderer,
} from "@glideapps/glide-data-grid";

export const ACTIONS_COL = "__actions";
export const ACTIONS_COL_W = 72;
export const ACTIONS_CELL_KIND = "actions" as const;

interface ActionsCellPayload {
  kind: typeof ACTIONS_CELL_KIND;
}

type ActionsCell = CustomCell<ActionsCellPayload>;

export const actionsRenderer: CustomRenderer<ActionsCell> = {
  kind: GridCellKind.Custom,
  isMatch: (cell): cell is ActionsCell =>
    (cell.data as ActionsCellPayload | undefined)?.kind === ACTIONS_CELL_KIND,
  measure: () => ACTIONS_COL_W,
  draw: () => undefined,
};
