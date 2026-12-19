import componentJson from "../../seed/component.json";
import coreJson from "../../seed/core.json";
import desktopJson from "../../seed/grid/desktop.json";
import mobileJson from "../../seed/grid/mobile.json";
import tabletJson from "../../seed/grid/tablet.json";
import wideJson from "../../seed/grid/wide.json";
import darkJson from "../../seed/semantic/dark.json";
import lightJson from "../../seed/semantic/light.json";
import { flattenTokens, type TokenMap } from "./tokens";

export const GRID_MODES = ["Mobile", "Tablet", "Desktop", "Wide"] as const;
export type GridMode = (typeof GRID_MODES)[number];

/** The token source, flattened once. Never write to it. */
export const seed: {
  core: TokenMap;
  semantic: Record<"Light" | "Dark", TokenMap>;
  component: TokenMap;
  grid: Record<GridMode, TokenMap>;
} = {
  core: flattenTokens(coreJson),
  semantic: { Light: flattenTokens(lightJson), Dark: flattenTokens(darkJson) },
  component: flattenTokens(componentJson),
  grid: {
    Mobile: flattenTokens(mobileJson),
    Tablet: flattenTokens(tabletJson),
    Desktop: flattenTokens(desktopJson),
    Wide: flattenTokens(wideJson),
  },
};
