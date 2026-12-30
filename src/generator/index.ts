import { calculateSlots, rampFor } from "./brand-colours";
import { generateGrid, type Fallback, type GridLayout } from "./grid";
import { scaleCore } from "./scale";
import { scopesFor, type Layer } from "./scopes";
import { GRID_MODES, seed, type GridMode } from "./seed";
import { OTHER_SLOTS, validateSettings, type BrandSlot, type Settings } from "./settings";
import { textStyles, type TextStyle } from "./text-styles";
import type { Token, TokenMap } from "./tokens";

export { GRID_MODES, type GridMode } from "./seed";
export {
  BASELINES,
  BRAND_SLOTS,
  DEFAULT_SETTINGS,
  EARLIER_SLOT_DEFAULTS,
  OTHER_SLOTS,
  SettingError,
  type BrandSlot,
  type OtherSlot,
  type Settings,
} from "./settings";

/** Keyed by token path. Aliases stay as "{path}" strings. */
export type TokenSet = {
  primitives: TokenMap;
  semantic: Record<"Light" | "Dark", TokenMap>;
  component: TokenMap;
  grid: Record<GridMode, TokenMap>;
  textStyles: TextStyle[];
  /** No entry means Figma has no variable type for the token. */
  scopes: ReadonlyMap<string, readonly VariableScope[]>;
  layouts: Record<GridMode, GridLayout>;
  fallbacks: Fallback[];
  /** The colour behind each brand slot, whether chosen or calculated. */
  brandColours: Record<BrandSlot, string>;
};

/** Shadows, durations, easings and the display line height, a percentage. */
const NOT_VARIABLES = ["boxShadow", "other"];

function chooseBrandColours({ brandColour, slotColours }: Settings): TokenSet["brandColours"] {
  const colours = { primary: brandColour.toUpperCase(), ...calculateSlots(brandColour) };
  for (const slot of OTHER_SLOTS) {
    const byHand = slotColours?.[slot];
    if (byHand) colours[slot] = byHand.toUpperCase();
  }
  return colours;
}

/** New values for core tokens that come from a setting, by path. */
function settingValues(
  brandColours: TokenSet["brandColours"],
  fonts: Settings["fonts"],
): Map<string, string> {
  return new Map([
    ...Object.entries(brandColours).flatMap(([slot, colour]) =>
      Object.entries(rampFor(colour)).map(([step, hex]): [string, string] => [
        `color.brand.${slot}.${step}`,
        hex,
      ]),
    ),
    ...Object.entries(fonts).map(([role, name]): [string, string] => [`font.family.${role}`, name]),
  ]);
}

/** Settings in, token set out. Throws a SettingError that names a bad setting. */
export function generate(settings: Settings): TokenSet {
  validateSettings(settings);

  const brandColours = chooseBrandColours(settings);
  const replaced = settingValues(brandColours, settings.fonts);
  const core = new Map<string, Token>(
    [...scaleCore(seed.core, settings.baseline)].map(([path, token]) => {
      const $value = replaced.get(path);
      return [path, $value === undefined ? token : { ...token, $value }];
    }),
  );
  const primitives = new Map([...core].filter(([, token]) => token.$type !== "typography"));

  const grids = {
    Mobile: generateGrid("Mobile", settings.viewports.Mobile, core),
    Tablet: generateGrid("Tablet", settings.viewports.Tablet, core),
    Desktop: generateGrid("Desktop", settings.viewports.Desktop, core),
    Wide: generateGrid("Wide", settings.viewports.Wide, core),
  };
  const perMode = <T>(pick: (grid: (typeof grids)[GridMode]) => T): Record<GridMode, T> => ({
    Mobile: pick(grids.Mobile),
    Tablet: pick(grids.Tablet),
    Desktop: pick(grids.Desktop),
    Wide: pick(grids.Wide),
  });

  const scopes = new Map<string, readonly VariableScope[]>();
  const addScopes = (layer: Layer, tokens: TokenMap) => {
    for (const [path, token] of tokens) {
      if (!NOT_VARIABLES.includes(token.$type)) scopes.set(path, scopesFor(path, token, layer));
    }
  };
  // Every mode of a collection holds the same tokens, so one mode is enough.
  addScopes("primitives", primitives);
  addScopes("semantic", seed.semantic.Light);
  addScopes("component", seed.component);
  addScopes("grid", grids.Mobile.tokens);

  return {
    primitives,
    semantic: seed.semantic,
    component: seed.component,
    grid: perMode((grid) => grid.tokens),
    textStyles: textStyles(core),
    scopes,
    layouts: perMode((grid) => grid.layout),
    fallbacks: GRID_MODES.flatMap((mode) => grids[mode].fallbacks),
    brandColours,
  };
}
