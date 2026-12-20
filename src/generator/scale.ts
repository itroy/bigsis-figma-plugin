import { roundFontSize } from "./rounding";
import type { Baseline } from "./settings";
import type { TokenMap } from "./tokens";

/** The baseline unit the seed values are written at. */
const SEED_BASELINE = 24;

type Rule = "scale" | "scale-font-size" | "fixed";

/** The longest matching path wins. A token with no rule is an error. */
const RULES: Record<string, Rule> = {
  space: "scale",
  "space.px": "fixed",
  rhythm: "scale",
  "size.icon": "scale",
  "size.control": "scale",
  "size.container": "fixed",
  "size.panel": "fixed",
  "font.size": "scale-font-size",
  "font.lineHeight": "scale",
  "font.lineHeight.display": "fixed",
  "font.spaceAfter": "scale",
  "font.family": "fixed",
  "font.weight": "fixed",
  "font.letterSpacing": "fixed",
  color: "fixed",
  radius: "fixed",
  borderWidth: "fixed",
  opacity: "fixed",
  duration: "fixed",
  easing: "fixed",
  breakpoint: "fixed",
  text: "fixed",
};

function ruleFor(path: string): Rule {
  const segments = path.split(".");
  for (let length = segments.length; length > 0; length--) {
    const rule = RULES[segments.slice(0, length).join(".")];
    if (rule) return rule;
  }
  throw new Error(`${path}: no scaling rule for this token`);
}

/** Returns a new map; the input is left alone. */
export function scaleCore(core: TokenMap, baseline: Baseline): TokenMap {
  return new Map(
    [...core].map(([path, token]) => {
      const rule = ruleFor(path);
      if (rule === "fixed") return [path, token];
      if (typeof token.$value !== "number") {
        throw new Error(`${path}: expected a number to scale, got ${JSON.stringify(token.$value)}`);
      }
      // Divide first: the factor is exact for every baseline option, and 1 at the seed's.
      const px = token.$value * (baseline / SEED_BASELINE);
      return [path, { ...token, $value: rule === "scale-font-size" ? roundFontSize(px) : px }];
    }),
  );
}
