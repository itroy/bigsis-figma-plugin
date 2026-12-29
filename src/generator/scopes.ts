import type { Token } from "./tokens";

// A scope decides which of Figma's pickers offer a variable. Rules come from
// the archived generator's build.py, except that primitive colours are hidden.

export type Layer = "primitives" | "semantic" | "component" | "grid";

// Text colours are offered on strokes and shapes too: icons, underlines and
// rules take the colour of the text they sit with.
const COLOUR_RULES: [scopes: readonly VariableScope[], patterns: string[]][] = [
  [
    ["FRAME_FILL", "SHAPE_FILL"],
    [
      "bg",
      "action.*.bg",
      "action.*.bg-hover",
      "action.*.bg-active",
      "action.*.bg-disabled",
      "brand.*.fill",
      "brand.*.surface",
      "highlight.*.fill",
      "highlight.*.surface",
      "status.*.solid",
      "status.*.surface",
      "field.bg",
      "field.bg-disabled",
      "card.bg",
      "input.bg",
      "menu.bg",
      "modal.bg",
      "modal.scrim",
    ],
  ],
  [
    ["TEXT_FILL", "STROKE_COLOR", "SHAPE_FILL"],
    [
      "fg",
      "action.*.fg",
      "action.*.fg-disabled",
      "brand.*.fg",
      "highlight.*.fg",
      "status.*.fg",
      "status.*.solid-fg",
      "field.fg",
      "field.placeholder",
      "input.fg",
      "input.placeholder",
    ],
  ],
  [
    ["STROKE_COLOR"],
    [
      "border",
      "action.*.border",
      "status.*.border",
      "field.border",
      "field.border-error",
      "field.border-focus",
      "field.border-hover",
      "card.border",
      "input.border",
    ],
  ],
  [["STROKE_COLOR", "EFFECT_COLOR"], ["focus"]],
];

const TYPE_SCOPES: Record<string, readonly VariableScope[]> = {
  spacing: ["GAP", "WIDTH_HEIGHT"],
  sizing: ["WIDTH_HEIGHT"],
  dimension: ["WIDTH_HEIGHT"],
  borderRadius: ["CORNER_RADIUS"],
  borderWidth: ["STROKE_FLOAT"],
  opacity: ["OPACITY"],
  fontFamilies: ["FONT_FAMILY"],
  fontWeights: ["FONT_STYLE"],
  fontSizes: ["FONT_SIZE"],
  lineHeights: ["LINE_HEIGHT"],
  letterSpacing: ["LETTER_SPACING"],
};

/** "*" stands for one segment, and a pattern also covers longer paths. */
function matches(pattern: string, path: string): boolean {
  const segments = path.split(".");
  return pattern.split(".").every((part, i) => segments[i] !== undefined && (part === "*" || part === segments[i]));
}

export function scopesFor(path: string, token: Token, layer: Layer): readonly VariableScope[] {
  if (token.$type !== "color") {
    const scopes = TYPE_SCOPES[token.$type];
    if (!scopes) throw new Error(`${path}: no scope rule for type "${token.$type}"`);
    return scopes;
  }
  // No scopes hides it from every picker: designers pick semantic colours.
  if (layer === "primitives") return [];
  const rule = COLOUR_RULES.find(([, patterns]) => patterns.some((p) => matches(p, path)));
  if (!rule) throw new Error(`${path}: no scope rule for this colour`);
  return rule[0];
}
