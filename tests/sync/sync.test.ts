import { expect, test } from "vitest";
import { DEFAULT_SETTINGS, generate, type Settings } from "../../src/generator";
import { applySync } from "../../src/sync/apply";
import { desiredCollections } from "../../src/sync/desired";
import { hasChanges, planSync, sameValue } from "../../src/sync/plan";
import { FakeVariables } from "../support/fake-variables";

const desired = (change: Partial<Settings> = {}) =>
  desiredCollections(generate({ ...DEFAULT_SETTINGS, ...change }));
const total = desired().flatMap((collection) => collection.variables).length;

async function applied(options = {}) {
  const api = new FakeVariables(options);
  const result = await applySync(api, desired());
  return { api, result };
}

test("an empty file plans everything as new, without writing", async () => {
  const api = new FakeVariables();
  const plan = await planSync(api, desired());
  expect(plan.newCollections).toEqual(["Primitives", "Semantic", "Component", "Grid"]);
  expect(plan.created).toHaveLength(total);
  expect([plan.changed, plan.unused, plan.conflicts]).toEqual([[], [], []]);
  expect(hasChanges(plan)).toBe(true);
  expect(api.writes).toBe(0);
});

test("applying, then planning again, finds nothing to do", async () => {
  const { api, result } = await applied();
  expect(result.failures).toEqual([]);
  expect(result.skippedModes).toEqual([]);
  expect(result.variables.size).toBe(total);
  const plan = await planSync(api, desired());
  expect(hasChanges(plan)).toBe(false);
  expect(plan.unchanged).toBe(total);
});

test("re-applying the same settings writes nothing", async () => {
  const { api } = await applied();
  api.writes = 0;
  await applySync(api, desired());
  expect(api.writes).toBe(0);
});

test("values, aliases, scopes and descriptions reach the file", async () => {
  const { api } = await applied();
  expect(api.value("Primitives", "space/4", "Value")).toBe(16);
  expect(api.value("Semantic", "fg/brand", "Dark")).toEqual({
    type: "VARIABLE_ALIAS",
    id: api.find("Primitives", "color/brand/primary/300").id,
  });
  expect(api.find("Primitives", "radius/md").scopes).toEqual(["CORNER_RADIUS"]);
  expect(api.find("Semantic", "bg/canvas").description).toBe("Page background.");
  expect(api.collections[1]?.modes.map((mode) => mode.name)).toEqual(["Light", "Dark"]);
});

test("a new brand colour changes only the five ramps, and IDs survive", async () => {
  const { api } = await applied();
  const ids = api.variables.map((variable) => variable.id);
  const next = desired({ brandColour: "#4A63F0" });

  const plan = await planSync(api, next);
  expect(plan.created).toEqual([]);
  expect(plan.changed).toHaveLength(55);
  expect(plan.changed.find((change) => change.name === "color/brand/primary/500")).toEqual({
    collection: "Primitives",
    name: "color/brand/primary/500",
    values: [{ mode: "Value", before: "#9D48C3", after: "#4A63F0" }],
    details: [],
  });

  await applySync(api, next);
  expect(api.variables.map((variable) => variable.id)).toEqual(ids);
  expect(hasChanges(await planSync(api, next))).toBe(false);
});

test("a margin that gains leftover pixels shows the alias and the number", async () => {
  const { api } = await applied();
  const plan = await planSync(
    api,
    desired({ viewports: { ...DEFAULT_SETTINGS.viewports, Mobile: 393 } }),
  );
  expect(plan.changed.find((change) => change.name === "grid/margin")?.values).toEqual([
    { mode: "Mobile", before: "space/4", after: "16.5" },
  ]);
});

test("edits made by hand are planned as changes", async () => {
  const { api } = await applied();
  api.find("Primitives", "radius/md").scopes = ["ALL_SCOPES"];
  api.find("Primitives", "radius/lg").description = "My note";
  const plan = await planSync(api, desired());
  expect(plan.changed.map(({ name, details }) => [name, details])).toEqual([
    ["radius/md", ["scopes"]],
  ]);
});

test("primitive colours from an earlier Apply are hidden in place", async () => {
  const { api } = await applied();
  const colour = api.find("Primitives", "color/brand/primary/500");
  const { id } = colour;
  colour.scopes = ["ALL_SCOPES"];
  expect((await planSync(api, desired())).changed).toEqual([
    { collection: "Primitives", name: "color/brand/primary/500", values: [], details: ["scopes"] },
  ]);
  await applySync(api, desired());
  expect(api.find("Primitives", "color/brand/primary/500")).toMatchObject({ id, scopes: [] });
});

test("the column count from an earlier Apply is renamed in place", async () => {
  const { api } = await applied();
  const count = api.find("Grid", "grid/count");
  const { id } = count;
  count.name = "grid/columns";

  const plan = await planSync(api, desired());
  expect(plan.changed).toEqual([
    { collection: "Grid", name: "grid/count", renamedFrom: "grid/columns", values: [], details: [] },
  ]);
  expect([plan.created, plan.unused]).toEqual([[], []]);

  await applySync(api, desired());
  expect(api.find("Grid", "grid/count").id).toBe(id);
  expect(hasChanges(await planSync(api, desired()))).toBe(false);
});

test("with both names in the file, the earlier one is flagged and left alone", async () => {
  const { api } = await applied();
  const grid = api.collections.find(({ name }) => name === "Grid")!;
  const earlier = api.createVariable("grid/columns", grid, "FLOAT");
  // Figma may list them in either order.
  api.variables.unshift(api.variables.pop()!);
  const plan = await planSync(api, desired());
  expect(plan.changed).toEqual([]);
  expect(plan.unused).toEqual([{ collection: "Grid", name: "grid/columns" }]);
  await applySync(api, desired());
  expect(earlier.name).toBe("grid/columns");
});

test("the same name in another collection is not renamed", async () => {
  const { api } = await applied();
  const own = api.createVariable("grid/columns", api.collections[0]!, "FLOAT");
  expect((await planSync(api, desired())).unused).toEqual([
    { collection: "Primitives", name: "grid/columns" },
  ]);
  await applySync(api, desired());
  expect(own.name).toBe("grid/columns");
});

test("variables we no longer produce are reported and kept", async () => {
  const { api } = await applied();
  const own = api.createVariable("my/own", api.collections[0]!, "FLOAT");
  const plan = await planSync(api, desired());
  expect(plan.unused).toEqual([{ collection: "Primitives", name: "my/own" }]);
  expect(hasChanges(plan)).toBe(false);
  await applySync(api, desired());
  expect(api.variables).toContain(own);
});

test("other collections are left out of it", async () => {
  const { api } = await applied();
  const other = api.createVariableCollection("Illustrations");
  api.createVariable("stroke", other, "FLOAT");
  expect((await planSync(api, desired())).unused).toEqual([]);
});

test("where only one mode is allowed, the rest are skipped and reported", async () => {
  const { api, result } = await applied({ modeLimit: 1 });
  expect(result.skippedModes).toEqual([
    { collection: "Semantic", mode: "Dark" },
    { collection: "Grid", mode: "Tablet" },
    { collection: "Grid", mode: "Desktop" },
    { collection: "Grid", mode: "Wide" },
  ]);
  expect(result.failures).toEqual([]);
  expect(api.value("Grid", "grid/viewport", "Mobile")).toBe(412);
});

test("a name already used for another type is left alone, with everything that aliases it", async () => {
  const api = new FakeVariables();
  const primitives = api.createVariableCollection("Primitives");
  const taken = api.createVariable("space/6", primitives, "STRING");
  const before = { ...taken.valuesByMode };

  const { conflicts } = await planSync(api, desired());
  expect(conflicts).toContainEqual({ collection: "Primitives", name: "space/6", reason: "type" });
  expect(conflicts).toContainEqual({ collection: "Component", name: "card/padding", reason: "alias" });
  expect(conflicts).toContainEqual({ collection: "Grid", name: "grid/gutter", reason: "alias" });

  const result = await applySync(api, desired());
  expect(result.failures).toEqual([]);
  expect(taken.valuesByMode).toEqual(before);
  expect(result.variables.has("Component/card/padding")).toBe(false);
});

test("a renamed single mode is used as it is; an added mode keeps its values", async () => {
  const { api } = await applied();
  const [primitives, semantic] = api.collections;
  primitives!.renameMode(primitives!.modes[0]!.modeId, "Default");
  const dim = semantic!.addMode("Dim");
  const own = { r: 0, g: 0, b: 0, a: 1 };
  api.find("Semantic", "bg/canvas").setValueForMode(dim, own);

  expect(hasChanges(await planSync(api, desired()))).toBe(false);
  await applySync(api, desired({ brandColour: "#4A63F0" }));
  expect(primitives!.modes).toHaveLength(1);
  expect(api.value("Semantic", "bg/canvas", "Dim")).toEqual(own);
});

test("a missing mode is added and filled in", async () => {
  const api = new FakeVariables();
  const semantic = api.createVariableCollection("Semantic");
  semantic.renameMode(semantic.modes[0]!.modeId, "Dark");
  expect((await planSync(api, desired())).newModes).toContainEqual({
    collection: "Semantic",
    mode: "Light",
  });
  await applySync(api, desired());
  expect(semantic.modes.map((mode) => mode.name)).toEqual(["Dark", "Light"]);
  expect(hasChanges(await planSync(api, desired()))).toBe(false);
});

test("a write that fails is reported and the rest go through", async () => {
  const { api, result } = await applied({ refuse: ["space/4"] });
  expect(result.failures).toEqual([
    { collection: "Primitives", name: "space/4", message: "in set: refused" },
  ]);
  expect(api.value("Primitives", "space/5", "Value")).toBe(20);
});

test("a single-mode collection keeps its mode's name, whatever it is", async () => {
  const api = new FakeVariables();
  const primitives = api.createVariableCollection("Primitives");
  await applySync(api, desired());
  expect(primitives.modes.map((mode) => mode.name)).toEqual(["Mode 1"]);
});

test("with extra modes added, the first mode of a renamed collection still gets the values", async () => {
  const { api } = await applied();
  const primitives = api.collections[0]!;
  primitives.renameMode(primitives.modes[0]!.modeId, "Default");
  primitives.addMode("Compact");
  const next = desired({ brandColour: "#4A63F0" });
  expect((await planSync(api, next)).changed).toHaveLength(55);
  await applySync(api, next);
  expect(primitives.modes.map((mode) => mode.name)).toEqual(["Default", "Compact"]);
  expect(hasChanges(await planSync(api, next))).toBe(false);
});

test("naming the first mode of an untouched collection is part of the plan", async () => {
  const api = new FakeVariables();
  const semantic = api.createVariableCollection("Semantic");
  const { newModes } = await planSync(api, desired());
  expect(newModes).toEqual([
    { collection: "Semantic", mode: "Light" },
    { collection: "Semantic", mode: "Dark" },
  ]);
  await applySync(api, desired());
  expect(semantic.modes.map((mode) => mode.name)).toEqual(["Light", "Dark"]);
});

test("a designer's own single mode is never taken over, nor filled with blanks", async () => {
  const api = new FakeVariables({ modeLimit: 1 });
  const semantic = api.createVariableCollection("Semantic");
  semantic.renameMode(semantic.modes[0]!.modeId, "Day");
  const { skippedModes } = await applySync(api, desired());
  expect(skippedModes).toContainEqual({ collection: "Semantic", mode: "Light" });
  expect(semantic.modes.map((mode) => mode.name)).toEqual(["Day"]);
  expect(api.variables.some((v) => v.variableCollectionId === semantic.id)).toBe(false);
});

test("a mode that fails for another reason is a failure, not a plan limit", async () => {
  const api = new FakeVariables();
  const semantic = api.createVariableCollection("Semantic");
  semantic.addMode = () => {
    throw new Error("in addMode: no edit access");
  };
  const { skippedModes, failures } = await applySync(api, desired());
  expect(skippedModes).toEqual([]);
  expect(failures[0]).toEqual({
    collection: "Semantic",
    name: "Semantic/Dark",
    message: "in addMode: no edit access",
  });
});

test("a collection that can't be created is named, and the others are written", async () => {
  const api = new FakeVariables({ refuseCollections: ["Grid"] });
  const { failures } = await applySync(api, desired());
  expect(failures).toEqual([{ collection: "Grid", name: "Grid", message: "in create: refused" }]);
  expect(api.value("Primitives", "space/4", "Value")).toBe(16);
});

test("extended collections and second collections with our name are ignored", async () => {
  const { api } = await applied();
  const twin = api.createVariableCollection("Primitives");
  const extended = { ...api.collections[0]!, id: "extended", isExtension: true };
  api.collections.unshift(extended as VariableCollection);
  api.writes = 0;
  expect(hasChanges(await planSync(api, desired()))).toBe(false);
  await applySync(api, desired());
  expect(api.writes).toBe(0);
  expect(api.variables.some((v) => v.variableCollectionId === twin.id)).toBe(false);
});

test("a tiny rounding error in a number is not a change", () => {
  expect(sameValue(Math.fround(16.3), 16.3, new Map())).toBe(true);
  expect(sameValue(16.5, 16.3, new Map())).toBe(false);
});
