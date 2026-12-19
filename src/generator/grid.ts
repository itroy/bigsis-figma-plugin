import { floorColumn } from "./rounding";
import { seed, type GridMode } from "./seed";
import { SettingError } from "./settings";
import { findAliases, type Token, type TokenMap } from "./tokens";

/** One span token per possible column count, in every mode. */
const SPAN_COUNT = 12;

export type GridLayout = {
  viewport: number;
  columns: number;
  gutter: number;
  column: number;
  used: number;
  /** After the leftover pixels are added, so it can be a half pixel. */
  margin: number;
};

/** A fraction that doesn't fit this mode's columns, so it covers the full width. */
export type Fallback = { mode: GridMode; fraction: string; columns: number };

export function layoutGrid(
  mode: GridMode,
  input: { viewport: number; columns: number; margin: number; gutter: number },
): GridLayout {
  const { viewport, columns, gutter } = input;
  const gutters = (columns - 1) * gutter;
  const column = floorColumn((viewport - 2 * input.margin - gutters) / columns);
  if (column < 1) {
    const narrowest = 2 * input.margin + gutters + columns;
    throw new SettingError(
      `viewports.${mode}`,
      `${viewport} is too narrow; the margins and gutters need at least ${narrowest}`,
      narrowest,
    );
  }
  const used = columns * column + gutters;
  return { viewport, columns, gutter, column, used, margin: (viewport - used) / 2 };
}

/** Width of n columns and the gutters between them, up to the full width. */
export function spanWidth(layout: GridLayout, n: number): number {
  const columns = Math.min(n, layout.columns);
  return columns * layout.column + (columns - 1) * layout.gutter;
}

/** Follows aliases from a grid token to its number. */
function numberAt(path: string, grid: TokenMap, core: TokenMap): number {
  const value = (grid.get(path) ?? core.get(path))?.$value;
  if (typeof value === "number") return value;
  const [alias] = findAliases(value);
  if (!alias) throw new Error(`${path}: expected a number or an alias to one`);
  return numberAt(alias, grid, core);
}

/** `core` is the scaled core map, so margins and gutters follow the baseline. */
export function generateGrid(
  mode: GridMode,
  viewport: number,
  core: TokenMap,
): { tokens: TokenMap; layout: GridLayout; fallbacks: Fallback[] } {
  const source = seed.grid[mode];
  const columns = numberAt("grid.columns", source, core);
  const margin = numberAt("grid.margin", source, core);
  const gutter = numberAt("grid.gutter", source, core);
  const layout = layoutGrid(mode, { viewport, columns, margin, gutter });

  const tokens = new Map<string, Token>(source);
  const setValue = (path: string, $value: number) =>
    tokens.set(path, { ...source.get(path)!, $value });
  setValue("grid.viewport", viewport);
  // With nothing left over, the margin keeps its alias to the spacing scale.
  if (layout.margin !== margin) setValue("grid.margin", layout.margin);
  for (let n = 1; n <= SPAN_COUNT; n++) {
    tokens.set(`grid.span.${n}`, { $value: spanWidth(layout, n), $type: "sizing" });
  }

  const fullWidth = `{grid.span.${columns}}`;
  const fallbacks = [...source]
    .filter(([path, token]) => path.startsWith("grid.span.") && token.$value === fullWidth)
    .map(([path]) => ({ mode, fraction: path.slice("grid.span.".length), columns }))
    .filter(({ fraction }) => fraction !== "full");

  return { tokens, layout, fallbacks };
}
