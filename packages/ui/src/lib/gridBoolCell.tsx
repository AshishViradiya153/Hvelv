"use client";

import {
  GridCellKind,
  type CustomCell,
  type CustomRenderer,
  type Theme,
} from "@glideapps/glide-data-grid";

import { parseCsvBool } from "@hvelv/shared/lib/csvBool";

import { Checkbox } from "../components/checkbox";

export const BOOL_CELL_KIND = "bool" as const;

export interface BoolCellState {
  kind: typeof BOOL_CELL_KIND;
  checked: boolean;
  disabled: boolean;
  inherited: boolean;
}

export type BoolCell = CustomCell<BoolCellState>;

const BOX = 16;

function drawCheckbox(
  ctx: CanvasRenderingContext2D,
  theme: Theme,
  rect: { x: number; y: number; width: number; height: number },
  checked: boolean,
  disabled: boolean,
  inherited: boolean,
  hover: number,
) {
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2;
  const x = cx - BOX / 2;
  const y = cy - BOX / 2;
  const alpha = disabled ? 0.5 : inherited ? 0.55 + 0.45 * hover : 1;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = checked ? theme.accentColor : theme.borderColor;
  ctx.fillStyle = checked ? theme.accentColor : theme.bgCell;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, BOX, BOX, 4);
  ctx.fill();
  ctx.stroke();

  if (checked) {
    ctx.strokeStyle = theme.accentFg;
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(x + 3, y + BOX / 2);
    ctx.lineTo(x + BOX / 2 - 0.5, y + BOX - 4);
    ctx.lineTo(x + BOX - 3, y + 3);
    ctx.stroke();
  }

  ctx.restore();
}

function commitBoolCell(cell: BoolCell, checked: boolean): BoolCell {
  return {
    ...cell,
    copyData: checked ? "true" : "false",
    data: { ...cell.data, checked },
  };
}

export const boolRenderer: CustomRenderer<BoolCell> = {
  kind: GridCellKind.Custom,
  isMatch: (cell): cell is BoolCell =>
    (cell.data as BoolCellState | undefined)?.kind === BOOL_CELL_KIND,
  needsHover: true,
  needsHoverPosition: true,
  measure: () => 108,
  draw: (args, cell) => {
    const { ctx, theme, rect, hoverAmount } = args;
    const { checked, disabled, inherited } = cell.data;
    drawCheckbox(ctx, theme, rect, checked, disabled, inherited, hoverAmount);
  },
  onClick: (args) => {
    const cell = args.cell;
    if (cell.data.disabled) return undefined;
    args.preventDefault();
    return commitBoolCell(cell, !cell.data.checked);
  },
  onPaste: (text, data) => {
    const parsed = parseCsvBool(text);
    if (parsed === undefined) return data;
    return { ...data, checked: parsed };
  },
  provideEditor: () => ({
    editor: function BoolCellEditor(props) {
      const { checked, disabled } = props.value.data;
      return (
        <div className="isolate size-full overflow-hidden">
          <div className="flex size-full items-center justify-center">
            <Checkbox
              checked={checked}
              disabled={disabled}
              aria-label="Toggle cell"
              onCheckedChange={(next) => {
                const on = next === true;
                const nextCell = commitBoolCell(props.value, on);
                props.onChange(nextCell);
                props.onFinishedEditing(nextCell, [0, 0]);
              }}
            />
          </div>
        </div>
      );
    },
    disablePadding: true,
    disableStyling: true,
  }),
};
