import { expect, test } from "vitest";
import { DEFAULT_SETTINGS, generate, type Settings } from "../../src/generator";
import { applyFile, needsApply, planFile } from "../../src/sync/file";
import { FakeText } from "../support/fake-text";
import { FakeVariables } from "../support/fake-variables";

function newFile(options?: ConstructorParameters<typeof FakeVariables>[0]) {
  const variables = new FakeVariables(options);
  const text = new FakeText(variables);
  const tokens = (change: Partial<Settings>) => generate({ ...DEFAULT_SETTINGS, ...change });
  return {
    variables,
    text,
    plan: (change: Partial<Settings> = {}) => planFile({ variables, text }, tokens(change), text.fonts),
    apply: (change: Partial<Settings> = {}) => applyFile({ variables, text }, tokens(change), text.fonts),
  };
}
const withDisplay = (display: string) => ({ fonts: { ...DEFAULT_SETTINGS.fonts, display } });
const boundTo = (variables: FakeVariables, style: TextStyle) =>
  Object.fromEntries(
    Object.entries(style.boundVariables ?? {}).map(([field, alias]) => [
      field,
      variables.variables.find(({ id }) => id === alias.id)?.name,
    ]),
  );

test("a new file gets every text style, with the seed's values", async () => {
  const { text, plan, apply } = newFile();
  const before = (await plan()).textStyles;
  expect(before.created).toHaveLength(18);
  expect([before.changed, before.missing, text.writes]).toEqual([[], [], 0]);

  expect((await apply()).failures).toEqual([]);
  expect(text.styles.map(({ name }) => name)).toEqual(before.created);
  expect(text.find("Display/LG")).toMatchObject({
    fontName: { family: "Inter", style: "Bold" },
    letterSpacing: { unit: "PERCENT", value: -2 },
    textCase: "ORIGINAL",
    description: "Hero and marketing headlines only. One per screen.",
  });
  expect(text.find("Overline").textCase).toBe("UPPER");
  expect(text.find("Code").fontName.family).toBe("JetBrains Mono");
});

test("family, weight, size and line height are bound to the variables", async () => {
  const { variables, text, apply } = newFile();
  await apply();
  expect(boundTo(variables, text.find("Heading/XL"))).toEqual({
    fontFamily: "font/family/display",
    fontStyle: "font/weight/bold",
    fontSize: "font/size/4xl",
    lineHeight: "font/lineHeight/4xl",
  });
});

test("applying the same settings again writes nothing", async () => {
  const { variables, text, plan, apply } = newFile();
  await apply();
  variables.writes = text.writes = 0;
  const again = await plan();
  expect(again.textStyles).toEqual({ created: [], changed: [], missing: [], reordered: [], unchanged: 18 });
  expect(needsApply(again)).toBe(false);
  await apply();
  expect([variables.writes, text.writes]).toEqual([0, 0]);
});

test("variable changes flow into the styles without touching them", async () => {
  const { text, plan, apply } = newFile();
  await apply();
  const ids = text.styles.map(({ id }) => id);
  text.writes = 0;
  const change = { ...withDisplay("Roboto"), baseline: 48 as const };
  expect((await plan(change)).textStyles).toMatchObject({ changed: [], unchanged: 18 });
  expect((await apply(change)).failures).toEqual([]);
  expect(text.writes).toBe(0);
  expect(text.styles.map(({ id }) => id)).toEqual(ids);
  expect(text.find("Display/LG").fontName).toEqual({ family: "Roboto", style: "Bold" });
  expect(text.find("Body/MD")).toMatchObject({ fontSize: 32, lineHeight: { unit: "PIXELS", value: 48 } });
});

test("a missing weight leaves that style as it looks, and blocks nothing else", async () => {
  const { variables, text, plan, apply } = newFile();
  await apply();
  const change = withDisplay("Regular Only");
  const { missing } = (await plan(change)).textStyles;
  expect(missing).toContainEqual({
    name: "Display/LG",
    role: "display",
    family: "Regular Only",
    weight: "Bold",
  });
  expect(missing.every(({ role }) => role === "display")).toBe(true);

  expect((await apply(change)).failures).toEqual([]);
  expect(variables.value("Primitives", "font/family/display", "Value")).toBe("Regular Only");
  expect(text.find("Display/LG").fontName).toEqual({ family: "Inter", style: "Bold" });
  expect(text.find("Body/MD").fontName.family).toBe("Inter");
  expect(needsApply(await plan(change))).toBe(false);

  await apply(withDisplay("Roboto"));
  expect(text.find("Display/LG").fontName).toEqual({ family: "Roboto", style: "Bold" });
  expect(boundTo(variables, text.find("Display/LG")).fontFamily).toBe("font/family/display");
});

test("a style left unchanged also keeps its size and line height", async () => {
  const { variables, text, apply } = newFile();
  await apply();
  const { fontSize, lineHeight } = text.find("Display/LG");
  await apply({ ...withDisplay("Regular Only"), baseline: 48 });
  expect(text.find("Display/LG")).toMatchObject({ fontSize, lineHeight });
  expect(text.find("Body/MD").fontSize).toBe(32);
  await apply({ ...withDisplay("Roboto"), baseline: 48 });
  expect(text.find("Display/LG").fontSize).toBe(fontSize * 2);
  expect(boundTo(variables, text.find("Display/LG")).fontSize).toBe("font/size/6xl");
});

test("whole families are loaded, for layers that use other weights", async () => {
  const { text, apply } = newFile();
  text.fonts.push({ family: "Inter", style: "Italic" }, { family: "Roboto", style: "Italic" });
  await apply();
  await apply(withDisplay("Roboto"));
  expect(text.isLoaded({ family: "Inter", style: "Italic" })).toBe(true);
  expect(text.isLoaded({ family: "Roboto", style: "Italic" })).toBe(true);
});

test("after reopening, a style can still be let go of its old font", async () => {
  const { text, apply } = newFile();
  await apply(withDisplay("Roboto"));
  text.reopen();
  expect((await apply(withDisplay("Regular Only"))).failures).toEqual([]);
  expect(text.find("Display/LG").fontName).toEqual({ family: "Roboto", style: "Bold" });
});

test("display line heights are a percentage, so they follow the font size", async () => {
  const { text, plan, apply } = newFile();
  await apply();
  for (const name of ["Display/LG", "Display/XL", "Display/6XL"]) {
    expect(text.find(name).lineHeight).toEqual({ unit: "PERCENT", value: 95 });
    expect(text.find(name).boundVariables).not.toHaveProperty("lineHeight");
  }
  expect((await plan()).textStyles.changed).toEqual([]);
});

test("a line height bound by an earlier Apply becomes the percentage, on the same style", async () => {
  const { variables, text, plan, apply } = newFile();
  await apply();
  const style = text.find("Display/LG");
  const { id } = style;
  style.setBoundVariable("lineHeight", variables.find("Primitives", "font/lineHeight/md"));
  expect((await plan()).textStyles.changed).toEqual([{ name: "Display/LG", fields: ["lineHeight"] }]);
  expect((await apply()).failures).toEqual([]);
  expect(text.find("Display/LG")).toMatchObject({ id, lineHeight: { unit: "PERCENT", value: 95 } });
});

const DISPLAY = ["LG", "XL", "2XL", "3XL", "4XL", "5XL", "6XL"].map((size) => `Display/${size}`);
const namesIn = (text: FakeText, folder: string) =>
  text.styles.map(({ name }) => name).filter((name) => name.startsWith(folder));

test("a style added later is put in its place, and the preview says so", async () => {
  const { text, plan, apply } = newFile();
  await apply();
  // As after an Apply that came before Display/XL existed.
  text.styles.push(...text.styles.splice(text.styles.indexOf(text.find("Display/XL")), 1));
  const ids = text.styles.map(({ id }) => id).sort();
  text.writes = 0;

  const before = await plan();
  expect(before.textStyles).toMatchObject({ changed: [], created: [], reordered: ["Display"] });
  expect(needsApply(before)).toBe(true);
  expect(text.writes).toBe(0);

  expect((await apply()).failures).toEqual([]);
  expect(namesIn(text, "Display/")).toEqual(DISPLAY);
  expect(text.styles.map(({ id }) => id).sort()).toEqual(ids);
  expect(needsApply(await plan())).toBe(false);
});

test("a style missing from a file that has the others is created in its place", async () => {
  const { text, plan, apply } = newFile();
  await apply();
  text.styles.splice(text.styles.indexOf(text.find("Display/3XL")), 1);
  expect((await plan()).textStyles).toMatchObject({ created: ["Display/3XL"], reordered: [] });
  await apply();
  expect(namesIn(text, "Display/")).toEqual(DISPLAY);
});

test("a designer's own style in one of our folders doesn't count as out of order", async () => {
  const { text, plan, apply } = newFile();
  await apply();
  text.createTextStyle().name = "Display/Mine";
  const own = text.styles.pop()!;
  text.styles.splice(text.styles.indexOf(text.find("Display/3XL")), 0, own);
  expect(needsApply(await plan())).toBe(false);
  text.writes = 0;
  await apply();
  expect(text.writes).toBe(0);
});

test("Display from an earlier Apply is renamed in place, and leads the folder", async () => {
  const { text, plan, apply } = newFile();
  await apply();
  const style = text.find("Display/LG");
  const { id } = style;
  style.name = "Display";
  text.writes = 0;

  const before = await plan();
  expect(before.textStyles).toMatchObject({
    created: [],
    changed: [{ name: "Display/LG", renamedFrom: "Display", fields: [] }],
    reordered: [],
  });
  expect(needsApply(before)).toBe(true);
  expect(text.writes).toBe(0);

  expect((await apply()).failures).toEqual([]);
  expect(text.find("Display/LG").id).toBe(id);
  expect(namesIn(text, "Display")).toEqual(DISPLAY);
  expect(needsApply(await plan())).toBe(false);
});

test("a Display style beside Display/LG is left alone", async () => {
  const { text, plan, apply } = newFile();
  await apply();
  const own = text.createTextStyle();
  own.name = "Display";
  expect(needsApply(await plan())).toBe(false);
  await apply();
  expect(own.name).toBe("Display");
});

test("with its font missing, Display keeps its name until the font is there", async () => {
  const { text, plan, apply } = newFile();
  await apply();
  text.find("Display/LG").name = "Display";
  const change = withDisplay("Regular Only");
  expect((await plan(change)).textStyles.changed).toEqual([]);
  expect((await apply(change)).failures).toEqual([]);
  expect(text.find("Display").fontName.family).toBe("Inter");
});

test("a style that can't be moved is named, and nothing else is held back", async () => {
  const { text, apply } = newFile();
  await apply();
  text.styles.push(...text.styles.splice(text.styles.indexOf(text.find("Display/XL")), 1));
  text.refuse = DISPLAY;
  const { failures } = await apply(withDisplay("Roboto"));
  expect(failures.map(({ name }) => name)).toEqual(["Display"]);
  expect(text.find("Heading/LG").fontName.family).toBe("Roboto");
});

test("a font that won't load is reported, and that style keeps its look", async () => {
  const { text, apply } = newFile();
  await apply();
  text.broken = ["Roboto/Bold"];
  const { failures } = await apply(withDisplay("Roboto"));
  const bold = ["/LG", "/XL", "/2XL", "/3XL", "/4XL", "/5XL", "/6XL"].map((size) => `Display${size}`);
  expect(failures.map(({ name }) => name)).toEqual([...bold, "Heading/XL"]);
  expect(text.find("Display/LG").fontName).toEqual({ family: "Inter", style: "Bold" });
  expect(text.find("Heading/LG").fontName).toEqual({ family: "Roboto", style: "Medium" });
});

test("the first of two styles with our name is ours", async () => {
  const { text, plan, apply } = newFile();
  await apply();
  text.createTextStyle().name = "Display/LG";
  text.writes = 0;
  expect((await plan()).textStyles.unchanged).toBe(18);
  await apply();
  expect(text.writes).toBe(0);
});

test("a style that lost only its weight binding gets it back", async () => {
  const { variables, text, plan, apply } = newFile();
  await apply();
  text.find("Display/LG").setBoundVariable("fontStyle", null);
  expect((await plan()).textStyles.changed).toEqual([{ name: "Display/LG", fields: ["weight"] }]);
  expect((await apply()).failures).toEqual([]);
  expect(boundTo(variables, text.find("Display/LG"))).toMatchObject({
    fontFamily: "font/family/display",
    fontStyle: "font/weight/bold",
  });
});

test("a style that was never created isn't created with the wrong weight", async () => {
  const { text, apply, plan } = newFile();
  await apply(withDisplay("Regular Only"));
  const names = text.styles.map(({ name }) => name);
  expect(names).not.toContain("Display/LG");
  expect(names).toContain("Body/MD");
  expect((await plan(withDisplay("Roboto"))).textStyles.created).toContain("Display/LG");
});

test("a font that isn't on this computer keeps its bindings", async () => {
  const { variables, text, plan, apply } = newFile();
  await apply(withDisplay("Roboto"));
  text.fonts.splice(0, Infinity, ...text.fonts.filter(({ family }) => family !== "Roboto"));
  const change = { ...withDisplay("Roboto"), brandColour: "#4A63F0" };
  expect((await plan(change)).textStyles.missing.map(({ name }) => name)).toContain("Display/LG");
  expect((await apply(change)).failures).toEqual([]);
  expect(variables.value("Primitives", "color/brand/primary/500", "Value")).toBeDefined();
  expect(boundTo(variables, text.find("Display/LG")).fontFamily).toBe("font/family/display");
});

test("a designer's style with our name is updated in place, and only what differs is listed", async () => {
  const { variables, text, plan, apply } = newFile();
  await apply();
  const body = text.find("Body/MD");
  await text.loadFontAsync(body.fontName);
  body.setBoundVariable("fontSize", null);
  body.fontSize = 99;
  body.letterSpacing = { unit: "PIXELS", value: 0 };
  expect((await plan()).textStyles.changed).toEqual([
    { name: "Body/MD", fields: ["fontSize", "letterSpacing"] },
  ]);
  await apply();
  expect(text.find("Body/MD")).toBe(body);
  expect(body).toMatchObject({ fontSize: 16, letterSpacing: { unit: "PERCENT", value: 0 } });
  expect(boundTo(variables, body).fontSize).toBe("font/size/md");
  expect(text.styles).toHaveLength(18);
});

test("other text styles are never touched", async () => {
  const { text, plan, apply } = newFile();
  const own = text.createTextStyle();
  own.name = "My/Own";
  await apply();
  expect(own).toMatchObject({ name: "My/Own", fontSize: 12, boundVariables: {} });
  expect((await plan()).textStyles.unchanged).toBe(18);
});

test("a style that can't be written is reported and the others still are", async () => {
  const { text, apply } = newFile();
  text.refuse = ["Body/MD"];
  const { failures } = await apply();
  expect(failures).toEqual([
    { collection: "Text styles", name: "Body/MD", message: "in set: refused" },
  ]);
  expect(text.find("Code").fontName.family).toBe("JetBrains Mono");
});

test("a style still gets its value when its variable can't be used", async () => {
  const { variables, text, plan, apply } = newFile();
  const primitives = variables.createVariableCollection("Primitives");
  variables.createVariable("font/size/md", primitives, "STRING");
  expect((await apply()).failures).toEqual([]);
  expect(text.find("Body/MD").fontSize).toBe(16);
  expect(boundTo(variables, text.find("Body/MD")).fontSize).toBeUndefined();
  expect(needsApply(await plan())).toBe(false);
});
