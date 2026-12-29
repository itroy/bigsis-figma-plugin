import { expect, test } from "vitest";
import { DEFAULT_SETTINGS, generate } from "../../src/generator";
import { desiredCollections, variableKey } from "../../src/sync/desired";

const build = (settings = DEFAULT_SETTINGS) => {
  const collections = desiredCollections(generate(settings));
  const variables = collections.flatMap((collection) => collection.variables);
  const byKey = new Map(variables.map((v) => [variableKey(v.collection, v.name), v]));
  return { collections, variables, byKey };
};
const { collections, variables, byKey } = build();

test("four collections with their modes", () => {
  expect(collections.map(({ name, modes }) => [name, ...modes])).toEqual([
    ["Primitives", "Value"],
    ["Semantic", "Light", "Dark"],
    ["Component", "Value"],
    ["Grid", "Mobile", "Tablet", "Desktop", "Wide"],
  ]);
});

test("colours become RGBA, including alpha", () => {
  expect(byKey.get("Primitives/color/brand/primary/500")).toMatchObject({
    type: "COLOR",
    values: { Value: { r: 157 / 255, g: 72 / 255, b: 195 / 255, a: 1 } },
  });
  expect(byKey.get("Primitives/color/alpha/black-40")?.values.Value).toMatchObject({ a: 102 / 255 });
});

test("numbers, strings and percentages", () => {
  expect(byKey.get("Primitives/space/4")).toMatchObject({ type: "FLOAT", values: { Value: 16 } });
  expect(byKey.get("Primitives/opacity/disabled")).toMatchObject({ type: "FLOAT", values: { Value: 40 } });
  expect(byKey.get("Primitives/font/family/mono")).toMatchObject({
    type: "STRING",
    values: { Value: "JetBrains Mono" },
  });
});

test("aliases point at the variable that holds the token", () => {
  expect(byKey.get("Semantic/fg/brand")?.values).toEqual({
    Light: { alias: "Primitives/color/brand/primary/600" },
    Dark: { alias: "Primitives/color/brand/primary/300" },
  });
  expect(byKey.get("Component/card/bg")?.values).toEqual({ Value: { alias: "Semantic/bg/surface" } });
  expect(byKey.get("Grid/grid/span/half")?.values.Mobile).toEqual({ alias: "Grid/grid/span/2" });
});

test("a grid margin can be an alias in one mode and a number in another", () => {
  const viewports = { ...DEFAULT_SETTINGS.viewports, Mobile: 393 };
  const margin = build({ ...DEFAULT_SETTINGS, viewports }).byKey.get("Grid/grid/margin");
  expect(margin?.values).toMatchObject({ Mobile: 16.5, Tablet: { alias: "Primitives/space/8" } });
});

test("shadows, motion and letter spacing are not variables", () => {
  const names = variables.map((variable) => variable.name);
  expect(names.filter((n) => /elevation|shadow|duration|easing|letterSpacing/.test(n))).toEqual([]);
});

test("only primitive colours are hidden, and descriptions carry over", () => {
  const isHidden = ({ scopes }: { scopes: readonly string[] }) => scopes.length === 0;
  const primitiveColours = variables.filter((v) => v.collection === "Primitives" && v.type === "COLOR");
  expect(variables.filter(isHidden)).toEqual(primitiveColours);
  expect(byKey.get("Semantic/bg/canvas")?.description).toBe("Page background.");
});

test("an alias to something that isn't a variable names the token", () => {
  const tokens = generate(DEFAULT_SETTINGS);
  const component = new Map([["card.gap", { $value: "{nope.gone}", $type: "spacing" }]]);
  expect(() => desiredCollections({ ...tokens, component })).toThrow("card.gap");
});
