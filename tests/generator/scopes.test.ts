import { expect, test } from "vitest";
import { scopesFor } from "../../src/generator/scopes";

test.each([
  ["color.brand.primary.500", "color", "primitives", ["ALL_SCOPES"]],
  ["bg.surface", "color", "semantic", ["FRAME_FILL", "SHAPE_FILL"]],
  ["action.primary.fg", "color", "semantic", ["TEXT_FILL", "STROKE_COLOR", "SHAPE_FILL"]],
  ["status.danger.border", "color", "semantic", ["STROKE_COLOR"]],
  ["focus.ring", "color", "semantic", ["STROKE_COLOR", "EFFECT_COLOR"]],
  ["space.4", "spacing", "primitives", ["GAP", "WIDTH_HEIGHT"]],
  ["radius.md", "borderRadius", "primitives", ["CORNER_RADIUS"]],
  ["font.lineHeight.md", "lineHeights", "primitives", ["LINE_HEIGHT"]],
] as const)("scopes for %s", (path, $type, layer, expected) => {
  expect(scopesFor(path, { $value: "", $type }, layer)).toEqual(expected);
});

test("a semantic colour or a type with no rule is named", () => {
  const colour = { $value: "", $type: "color" };
  const mystery = { $value: 1, $type: "mystery" };
  expect(() => scopesFor("odd.thing", colour, "semantic")).toThrow("odd.thing");
  expect(() => scopesFor("odd.type", mystery, "primitives")).toThrow("odd.type");
});
