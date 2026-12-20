import { beforeEach, expect, test } from "vitest";
import { DEFAULT_SETTINGS, generate } from "../../src/generator";
import { namesHere } from "../../src/relink/names";
import { scan } from "../../src/relink/relink";
import { applyFile } from "../../src/sync/file";
import { alias, FakePage, solid } from "../support/fake-page";
import { FakeVariables } from "../support/fake-variables";

const tokens = generate(DEFAULT_SETTINGS);
let file: FakePage;

/** Both files hold Big Sis, and the old one has some earlier names too. */
beforeEach(async () => {
  file = await twoFiles();
});
async function twoFiles(here?: FakeVariables): Promise<FakePage> {
  const made = new FakePage(here);
  await applyFile({ variables: made.old, text: made.oldText }, tokens, made.oldText.fonts);
  await applyFile({ variables: made.here, text: made.text }, tokens, made.text.fonts);
  made.text.reopen();
  return made;
}
const old = (name: string, collection = "Primitives") => file.old.find(collection, name);
const here = (name: string, collection = "Primitives") => file.here.find(collection, name);
const oldStyle = (name: string) => `old-${file.oldText.find(name).id}`;
function oldExtra(name: string, type: VariableResolvedDataType = "COLOR") {
  return file.old.createVariable(name, file.old.collections[0]!, type);
}
const modeId = (variables: FakeVariables, collection: string, mode: string) => {
  const found = variables.collections.find(({ name }) => name === collection)!;
  return { [found.id]: found.modes.find(({ name }) => name === mode)!.modeId };
};
const dark = () => modeId(file.old, "Semantic", "Dark");
const hereDark = () => modeId(file.here, "Semantic", "Dark");
const binding = (name = "space/4") => ({ boundVariables: { itemSpacing: alias(old(name)) } });
async function relink() {
  const { plan, move } = (await scan(file.port()))!;
  return { plan, ...(await move()) };
}

test("earlier names lead to today's", () => {
  expect(namesHere("space/4")).toEqual(["space/4"]);
  expect(namesHere("color/brand/hero/500")).toEqual(["color/brand/hero/500", "color/brand/primary/500"]);
  expect(namesHere("color/brand/950")[1]).toBe("color/brand/primary/950");
  expect(namesHere("brand/hero/surface")[1]).toBe("brand/primary/surface");
  expect(namesHere("fg/on-brand-hero")[1]).toBe("fg/on-brand-primary");
  expect(namesHere("grid/columns")[1]).toBe("grid/count");
});

test.each([
  ["Display", "Display"],
  ["Display", "Display/LG"],
  ["Display/LG", "Display"],
  ["Display/LG", "Display/LG"],
])("text in the other file's %s moves to this file's %s", async (theirs, ours) => {
  file.oldText.find("Display/LG").name = theirs;
  const to = file.text.find("Display/LG");
  to.name = ours;
  const layer = file.textLayer([{ characters: "Hi", textStyleId: oldStyle(theirs) }]);
  file.page.children = [layer];
  const { plan, failures } = await relink();
  expect(plan).toMatchObject({ textStyles: 1, unmatched: [] });
  expect(failures).toEqual([]);
  expect(layer.getStyledTextSegments(["textStyleId"])[0]!.textStyleId).toBe(to.id);
});

test("scanning changes nothing and counts what would move", async () => {
  file.page.children = [
    file.layer("FRAME", {
      boundVariables: { itemSpacing: alias(old("space/4")), width: alias(here("space/5")) },
      fills: [solid(old("bg/canvas", "Semantic"))],
      children: [file.textLayer([{ characters: "Hi", textStyleId: oldStyle("Body/MD") }])],
    }),
  ];
  const { plan } = (await scan(file.port()))!;
  expect(plan).toEqual({
    ready: true,
    selected: 0,
    variables: 2,
    textStyles: 1,
    modes: 0,
    unmatched: [],
    stuck: [],
    copies: [],
    elsewhere: 0,
  });
  expect(file.writes).toBe(0);
});

test("every kind of link moves, and a second press finds nothing", async () => {
  const effect = { type: "DROP_SHADOW", boundVariables: { color: alias(old("color/neutral/900")) } };
  const grid = { pattern: "COLUMNS", boundVariables: { gutterSize: alias(old("space/6")) } };
  const gradient = {
    type: "GRADIENT_LINEAR",
    gradientStops: [
      { position: 0, color: { r: 0, g: 0, b: 0, a: 1 } },
      { position: 1, color: { r: 1, g: 1, b: 1, a: 1 }, boundVariables: { color: alias(old("color/neutral/50")) } },
    ],
  };
  const frame = file.layer("FRAME", {
    boundVariables: { topLeftRadius: alias(old("radius/md")), fills: [alias(old("color/neutral/900"))] },
    fills: [solid(), solid(old("color/neutral/900")), gradient],
    strokes: [solid(old("color/neutral/100"))],
    effects: [effect],
    layoutGrids: [grid],
  }) as FrameNode;
  file.page.children = [frame];

  expect(await relink()).toMatchObject({ plan: { variables: 6 }, moved: 6, failures: [] });
  const fills = frame.fills as Paint[];
  expect(fills[0]).toEqual(solid());
  expect(fills[1]).toEqual(solid(here("color/neutral/900")));
  expect((fills[2] as GradientPaint).gradientStops[1]!.boundVariables).toEqual({
    color: alias(here("color/neutral/50")),
  });
  expect((frame.strokes[0] as SolidPaint).boundVariables?.color).toEqual(alias(here("color/neutral/100")));
  expect(frame.effects[0]).toMatchObject({ boundVariables: { color: alias(here("color/neutral/900")) } });
  expect(frame.layoutGrids[0]!.boundVariables).toEqual({ gutterSize: alias(here("space/6")) });
  expect(frame.boundVariables?.topLeftRadius).toEqual(alias(here("radius/md")));
  expect(await relink()).toMatchObject({ plan: { variables: 0 }, moved: 0 });
});

test("a renamed variable moves; one with no match, or another type, is listed and kept", async () => {
  const hero = oldExtra("color/brand/hero/500");
  const viewport = oldExtra("viewport/mobile", "FLOAT");
  file.here.createVariable("odd", file.here.collections[0]!, "STRING");
  const odd = oldExtra("odd", "FLOAT");
  const frame = file.layer("FRAME", {
    fills: [solid(hero)],
    boundVariables: { width: alias(viewport), height: alias(viewport), opacity: alias(odd) },
  }) as FrameNode;
  file.page.children = [frame];
  const { plan } = await relink();
  expect(plan.variables).toBe(1);
  expect(plan.unmatched).toEqual([
    { kind: "variable", name: "Primitives/viewport/mobile", count: 2 },
    { kind: "variable", name: "Primitives/odd", count: 1 },
  ]);
  expect((frame.fills as SolidPaint[])[0]).toEqual(solid(here("color/brand/primary/500")));
  expect(frame.boundVariables?.width).toEqual(alias(viewport));
});

test("only the selection is touched when there is one", async () => {
  const bound = () => ({ boundVariables: { itemSpacing: alias(old("space/4")) } });
  const [one, two] = [file.layer("FRAME", bound()), file.layer("FRAME", bound())];
  file.page.children = [one, two];
  file.page.selection = [two];
  expect((await relink()).plan).toMatchObject({ selected: 1, variables: 1 });
  expect((one as FrameNode).boundVariables?.itemSpacing).toEqual(alias(old("space/4")));
});

test("each part of a text moves on its own", async () => {
  const text = file.textLayer([
    { characters: "Big ", textStyleId: oldStyle("Heading/LG"), fills: [solid(old("fg/default", "Semantic"))] },
    { characters: "sis", fills: [solid(old("fg/brand", "Semantic"))], boundVariables: { fontSize: alias(old("font/size/md")) } },
  ]);
  file.page.children = [text];
  expect(await relink()).toMatchObject({ plan: { variables: 3, textStyles: 1 }, moved: 4, failures: [] });
  const [big, sis] = text.getStyledTextSegments(["fills", "textStyleId", "boundVariables"]);
  expect(big!.textStyleId).toBe(file.text.find("Heading/LG").id);
  expect(big!.fills).toEqual([solid(here("fg/default", "Semantic"))]);
  expect(sis!.fills).toEqual([solid(here("fg/brand", "Semantic"))]);
  expect(sis!.boundVariables).toEqual({ fontSize: alias(here("font/size/md")) });
});

test("a font family bound to a variable loads the font it leads to", async () => {
  const text = file.textLayer([
    { characters: "Hi", boundVariables: { fontFamily: alias(old("font/family/mono")) } },
  ]);
  file.page.children = [text];
  expect((await relink()).failures).toEqual([]);
  expect(text.getStyledTextSegments(["fontName"])[0]!.fontName.family).toBe("JetBrains Mono");
});

test("bold and underlined words inside a style stay that way", async () => {
  const text = file.textLayer([
    { characters: "Very ", textStyleId: oldStyle("Body/MD") },
    {
      characters: "bold",
      textStyleId: oldStyle("Body/MD"),
      fontName: { family: "Inter", style: "Bold" },
      textStyleOverrides: [{ type: "SEMANTIC_WEIGHT" }, { type: "TEXT_DECORATION" }],
      ...{ textDecoration: "UNDERLINE" },
    },
  ]);
  file.page.children = [text];
  await relink();
  expect(text.getStyledTextSegments(["fontName", "textDecoration"])).toMatchObject([
    { fontName: { style: "Regular" } },
    { fontName: { style: "Bold" }, textDecoration: "UNDERLINE" },
  ]);
});

test("a colour, shadow or text style from elsewhere is kept, with the variables behind it", async () => {
  file.foreignStyles.set("F", { name: "Elevation/Light/Raised", remote: true, type: "EFFECT" });
  file.foreignStyles.set("T", { name: "Their/Title", remote: true, type: "TEXT" });
  const frame = file.layer("FRAME", {
    effectStyleId: "F",
    effects: [{ type: "DROP_SHADOW", boundVariables: { color: alias(old("color/neutral/900")) } }],
  }) as FrameNode;
  const text = file.textLayer([
    { characters: "Hi", textStyleId: "T", boundVariables: { fontSize: alias(old("font/size/md")) } },
  ]);
  file.page.children = [frame, text];
  const { plan, moved } = await relink();
  expect(plan.unmatched).toEqual([
    { kind: "style", name: "Elevation/Light/Raised", count: 1 },
    { kind: "style", name: "Their/Title", count: 1 },
  ]);
  expect([moved, file.writes, frame.effectStyleId]).toEqual([0, 0, "F"]);
});

test("a Dark frame gets this file's Dark and keeps the old one for what still follows it", async () => {
  const frame = file.layer("FRAME", { modes: modeId(file.old, "Semantic", "Dark") }) as FrameNode;
  file.page.children = [frame];
  expect(await relink()).toMatchObject({ plan: { modes: 1 }, moved: 1 });
  expect(frame.explicitVariableModes).toEqual({
    ...modeId(file.old, "Semantic", "Dark"),
    ...modeId(file.here, "Semantic", "Dark"),
  });
  expect((await relink()).plan.modes).toBe(0);
});

test("a mode the designer already chose here wins, and a missing mode is listed", async () => {
  const light = modeId(file.here, "Semantic", "Light");
  const frame = file.layer("FRAME", { modes: { ...modeId(file.old, "Semantic", "Dark"), ...light } });
  file.page.children = [frame];
  expect((await relink()).plan).toMatchObject({ modes: 0, unmatched: [] });

  file = await twoFiles(new FakeVariables({ modeLimit: 1 }));
  file.page.children = [file.layer("FRAME", { modes: modeId(file.old, "Semantic", "Dark") })];
  expect((await relink()).plan.unmatched).toEqual([{ kind: "mode", name: "Semantic: Dark", count: 1 }]);
});

test("a mode set on the page moves there for the whole page, and onto a layer selected on it", async () => {
  Object.assign(file.page.explicitVariableModes, modeId(file.old, "Semantic", "Dark"));
  const frame = file.layer("FRAME");
  file.page.children = [frame];
  expect((await scan(file.port()))!.plan.modes).toBe(1);
  file.page.selection = [frame];
  await relink();
  expect((frame as FrameNode).explicitVariableModes).toEqual(hereDark());
  expect(file.page.explicitVariableModes).toEqual(dark());
});

test("component copies are left alone, and listed unless their main is relinked too", async () => {
  const inside = () => [file.layer("FRAME", { fills: [solid(old("color/neutral/900"))] })];
  const main = file.layer("COMPONENT", { name: "Button", children: inside() });
  const follows = file.instance(main, inside(), "Follows");
  const stays = file.instance(null, inside(), "Stays");
  const clean = file.instance(null, [file.layer("FRAME")], "Clean");
  file.page.children = [main, follows, stays, clean];
  const { plan, moved } = await relink();
  expect(plan.copies).toEqual(["Stays"]);
  expect([plan.variables, moved]).toEqual([1, 1]);

  file.page.selection = [follows];
  // Its main is fine by now, so what's left is the copy's own override.
  expect((await scan(file.port()))!.plan).toMatchObject({ variables: 0, copies: ["Follows"] });
});

test("a layer that can't be changed is named, and the rest go through", async () => {
  const bound = { boundVariables: { itemSpacing: alias(old("space/4")) } };
  const good = file.layer("FRAME", { name: "Good", ...bound }) as FrameNode;
  file.page.children = [file.layer("FRAME", { name: "Bad", ...bound }), good];
  file.refuse = ["Bad"];
  expect(await relink()).toMatchObject({
    moved: 1,
    failures: [{ layer: "Bad", message: "in set: refused" }],
  });
  expect(good.boundVariables?.itemSpacing).toEqual(alias(here("space/4")));
});

test("a variable that can't be read is listed under its ID", async () => {
  const gone = { type: "VARIABLE_ALIAS", id: "gone" };
  file.page.children = [file.layer("FRAME", { boundVariables: { width: gone } })];
  expect((await scan(file.port()))!.plan.unmatched).toEqual([{ kind: "variable", name: "gone", count: 1 }]);
});

test("a file without Big Sis says so", async () => {
  const empty = new FakePage();
  expect((await scan(empty.port()))!.plan.ready).toBe(false);
});

test("the fingerprint changes when a link does", async () => {
  const frame = file.layer("FRAME", { boundVariables: { width: alias(old("space/4")) } }) as FrameNode;
  file.page.children = [frame];
  const before = (await scan(file.port()))!.fingerprint;
  expect((await scan(file.port()))!.fingerprint).toBe(before);
  frame.setBoundVariable("width", old("space/5"));
  expect((await scan(file.port()))!.fingerprint).not.toBe(before);
});

test("relinking never writes to a variable or a style", async () => {
  file.here.writes = file.text.writes = file.old.writes = file.oldText.writes = 0;
  file.page.children = [
    file.layer("FRAME", { fills: [solid(old("color/neutral/900"))] }),
    file.textLayer([{ characters: "Hi", textStyleId: oldStyle("Body/MD") }]),
  ];
  await relink();
  expect([file.here.writes, file.text.writes, file.old.writes, file.oldText.writes]).toEqual([0, 0, 0, 0]);
});

// Modes: a variable that moves must keep reading the mode it read before.

test("a copy with its own Dark keeps it when its main component is relinked", async () => {
  const main = file.layer("COMPONENT", { name: "Button", ...binding() });
  const inner = file.layer("FRAME", { modes: dark() }) as FrameNode;
  const copy = file.instance(main, [inner], "Copy") as InstanceNode;
  Object.assign(copy.explicitVariableModes, dark());
  file.page.children = [main, copy];
  expect(await relink()).toMatchObject({ plan: { variables: 1, modes: 2, copies: [] }, failures: [] });
  expect(copy.explicitVariableModes).toMatchObject(hereDark());
  expect(inner.explicitVariableModes).toMatchObject(hereDark());
});

test("a copy left alone isn't given modes either", async () => {
  const copy = file.instance(null, [file.layer("FRAME", binding())], "Stays") as InstanceNode;
  Object.assign(copy.explicitVariableModes, dark());
  file.page.children = [copy];
  expect((await relink()).plan).toMatchObject({ modes: 0, copies: ["Stays"] });
  expect(file.writes).toBe(0);
});

test("a layer selected inside a Dark frame gets the Dark it inherits", async () => {
  const inner = file.layer("FRAME", binding()) as FrameNode;
  const middle = file.layer("FRAME", { children: [inner] }) as FrameNode;
  const outer = file.layer("FRAME", { modes: dark(), children: [middle] }) as FrameNode;
  file.page.children = [outer];
  file.page.selection = [inner];
  expect((await relink()).plan).toMatchObject({ variables: 1, modes: 1 });
  expect(inner.explicitVariableModes).toEqual(hereDark());
  expect([outer, middle].map((node) => Object.keys(node.explicitVariableModes).length)).toEqual([1, 0]);
});

test("the nearest frame decides which mode is inherited, and one set here already is enough", async () => {
  const light = modeId(file.old, "Semantic", "Light");
  const inner = file.layer("FRAME", binding()) as FrameNode;
  const middle = file.layer("FRAME", { modes: light, children: [inner] });
  file.page.children = [file.layer("FRAME", { modes: dark(), children: [middle] })];
  file.page.selection = [inner];
  await relink();
  expect(inner.explicitVariableModes).toEqual(modeId(file.here, "Semantic", "Light"));

  const other = file.layer("FRAME", binding());
  file.page.children = [file.layer("FRAME", { modes: { ...dark(), ...hereDark() }, children: [other] })];
  file.page.selection = [other];
  expect((await relink()).plan.modes).toBe(0);
});

test("a mode of a collection this file doesn't have is listed", async () => {
  const brand = file.old.createVariableCollection("Brands");
  brand.addMode("Second");
  file.page.children = [file.layer("FRAME", { modes: modeId(file.old, "Brands", "Second") })];
  expect((await relink()).plan.unmatched).toEqual([{ kind: "mode", name: "Brands: Second", count: 1 }]);
});

// Component copies

test("a layer selected inside a copy is left alone, and the copy listed", async () => {
  const inside = file.layer("FRAME", binding());
  file.page.children = [file.instance(null, [inside, file.layer("FRAME")], "Card")];
  file.page.selection = [inside];
  expect(await relink()).toMatchObject({ plan: { variables: 0, copies: ["Card"] }, moved: 0 });
  expect(file.writes).toBe(0);
});

test("a copy follows through a component nested in its main", async () => {
  const inner = file.layer("COMPONENT", { name: "Icon", ...binding() });
  const outer = file.layer("COMPONENT", {
    name: "Button",
    children: [file.instance(inner, [file.layer("FRAME", binding())], "Icon copy")],
  });
  const nested = file.instance(inner, [file.layer("FRAME", binding())], "Nested");
  file.page.children = [inner, outer, file.instance(outer, [nested], "Button copy")];
  expect((await relink()).plan).toMatchObject({ variables: 1, copies: [] });
});

test("a copy whose links have no match is listed, unless its main already says so", async () => {
  const viewport = oldExtra("viewport/mobile", "FLOAT");
  const inside = () => [file.layer("FRAME", { boundVariables: { width: alias(viewport) } })];
  const main = file.layer("COMPONENT", { name: "Main", children: inside() });
  file.page.children = [main, file.instance(main, inside(), "Follows"), file.instance(null, inside(), "Stays")];
  const { plan } = await relink();
  expect(plan.unmatched).toEqual([{ kind: "variable", name: "Primitives/viewport/mobile", count: 1 }]);
  expect(plan.copies).toEqual(["Stays"]);
});

test("copies outside the selection that will follow are counted", async () => {
  const main = file.layer("COMPONENT", { name: "Main", ...binding() });
  const copy = () => file.instance(main, [], "Copy");
  file.page.children = [main, copy(), copy()];
  expect((await scan(file.port()))!.plan.elsewhere).toBe(0);
  file.page.selection = [main];
  expect((await scan(file.port()))!.plan.elsewhere).toBe(2);
});

test("a main component with many copies is read once", async () => {
  let reads = 0;
  const part = file.layer("FRAME", binding());
  const main = file.layer("COMPONENT", { name: "Main", children: [part] });
  const { children } = main as ComponentNode;
  Object.defineProperty(main, "children", { get: () => (reads++, children) });
  file.page.children = [main, ...Array.from({ length: 50 }, () => file.instance(main, [], "Copy"))];
  await scan(file.port());
  expect(reads).toBeLessThan(10);
});

// Styles own their properties

test.each([
  ["fills", "fillStyleId"],
  ["strokes", "strokeStyleId"],
])("%s from a colour style keep the style", async (property, styleId) => {
  file.foreignStyles.set("C", { name: "Their/Blue", remote: true, type: "PAINT" });
  const frame = file.layer("FRAME", {
    [property]: [solid(old("color/neutral/900"))],
    [styleId]: "C",
    boundVariables: { [property]: [alias(old("color/neutral/900"))] },
  });
  file.page.children = [frame];
  const { plan } = await relink();
  expect(plan).toMatchObject({ variables: 0, stuck: [], unmatched: [{ name: "Their/Blue" }] });
  expect((frame as unknown as Record<string, unknown>)[styleId]).toBe("C");
});

test("a grid style and a colour style on part of a text are kept too", async () => {
  file.foreignStyles.set("G", { name: "Their/Grid", remote: true, type: "GRID" });
  file.foreignStyles.set("C", { name: "Their/Blue", remote: true, type: "PAINT" });
  const grid = { pattern: "COLUMNS", boundVariables: { gutterSize: alias(old("space/6")) } };
  file.page.children = [
    file.layer("FRAME", { gridStyleId: "G", layoutGrids: [grid] }),
    file.textLayer([{ characters: "Hi", fillStyleId: "C", fills: [solid(old("color/neutral/900"))] }]),
  ];
  const { plan } = await relink();
  expect(plan.unmatched.map(({ name }) => name)).toEqual(["Their/Grid", "Their/Blue"]);
  expect([plan.variables, file.writes]).toEqual([0, 0]);
});

test("this file's own styles are left out of it", async () => {
  file.foreignStyles.set("M", { name: "Mine", remote: false, type: "PAINT" });
  const own = file.text.find("Body/MD").id;
  file.page.children = [
    file.layer("FRAME", { fillStyleId: "M", fills: [solid()] }),
    file.textLayer([{ characters: "Hi", textStyleId: own }]),
  ];
  expect((await relink()).plan).toMatchObject({ textStyles: 0, unmatched: [] });
});

test("the first of two text styles with one name is used", async () => {
  const first = file.text.find("Body/MD");
  file.text.createTextStyle().name = "Body/MD";
  const text = file.textLayer([{ characters: "Hi", textStyleId: oldStyle("Body/MD") }]);
  file.page.children = [text];
  await relink();
  expect(text.getStyledTextSegments(["textStyleId"])[0]!.textStyleId).toBe(first.id);
});

// Text

const boldWord = (style: string): Parameters<FakePage["textLayer"]>[0] => [
  {
    characters: "bold",
    textStyleId: oldStyle("Body/MD"),
    fontName: { family: "Inter", style },
    textStyleOverrides: [{ type: "SEMANTIC_WEIGHT" }],
  },
];

test("a word whose weight can't be kept isn't touched at all", async () => {
  const text = file.textLayer(boldWord("Black"));
  file.page.children = [text];
  const { moved, failures } = await relink();
  expect([moved, failures.length, file.writes]).toEqual([0, 1, 0]);
  expect(text.getStyledTextSegments(["textStyleId"])[0]!.textStyleId).toBe(oldStyle("Body/MD"));
});

test("if putting a weight back takes the text style off, that is reported", async () => {
  file.fontDetachesStyle = true;
  file.page.children = [file.textLayer(boldWord("Bold"), "Intro")];
  expect((await relink()).failures).toMatchObject([{ layer: "Intro" }]);
});

test("an underline keeps its colour", async () => {
  const color = { value: solid() };
  const text = file.textLayer([
    {
      characters: "link",
      textStyleId: oldStyle("Body/MD"),
      textStyleOverrides: [{ type: "TEXT_DECORATION" }],
      ...{ textDecoration: "UNDERLINE", textDecorationColor: color },
    },
  ]);
  file.page.children = [text];
  expect((await relink()).failures).toEqual([]);
  expect(text.getStyledTextSegments(["textDecoration", "textDecorationColor"])[0]).toMatchObject({
    textDecoration: "UNDERLINE",
    textDecorationColor: color,
  });
});

test("text on a path is handled like other text", async () => {
  file.page.children = [
    file.textLayer([{ characters: "Hi", textStyleId: oldStyle("Body/MD") }], "Path", "TEXT_PATH"),
  ];
  expect(await relink()).toMatchObject({ plan: { textStyles: 1 }, moved: 1, failures: [] });
});

test("empty text moves its style and its links", async () => {
  const styled = Object.assign(file.textLayer([], "Empty"), {
    textStyleId: oldStyle("Body/MD"),
    setTextStyleIdAsync: async (id: string) => void Object.assign(styled, { textStyleId: id }),
  });
  const bound = file.layer("TEXT", { boundVariables: { fontSize: [alias(old("font/size/md"))] } });
  Object.assign(bound, { textStyleId: "", getStyledTextSegments: () => [] });
  file.page.children = [styled, bound];
  expect(await relink()).toMatchObject({ plan: { textStyles: 1, variables: 1 }, moved: 2, failures: [] });
  expect(styled.textStyleId).toBe(file.text.find("Body/MD").id);
  expect((bound as TextNode).boundVariables?.fontSize).toEqual(alias(here("font/size/md")));
});

// Nothing goes missing quietly

test("links the plugin can't move are listed as such", async () => {
  const ink = alias(old("color/neutral/900"));
  file.page.children = [
    // A vector whose regions have different fills.
    file.layer("VECTOR", { fills: Symbol("mixed"), boundVariables: { fills: [ink] } }),
    file.layer("FRAME", { effects: [{ type: "SHADER", properties: { tint: ink } }] }),
    file.layer("COMPONENT", {
      componentPropertyDefinitions: { Label: { boundVariables: { defaultValue: ink } } },
    }),
  ];
  expect((await relink()).plan).toMatchObject({
    variables: 0,
    unmatched: [],
    stuck: [{ kind: "variable", name: "Primitives/color/neutral/900", count: 3 }],
  });
});

test("a gradient stop keeps its position and colour", async () => {
  const stop = (position: number, color: RGBA, variable?: Variable) => ({
    position,
    color,
    ...(variable && { boundVariables: { color: alias(variable) } }),
  });
  const [red, blue] = [{ r: 1, g: 0, b: 0, a: 0.5 }, { r: 0, g: 0, b: 1, a: 1 }];
  const gradientStops = [stop(0, red), stop(1, blue, old("color/neutral/50"))];
  const frame = file.layer("FRAME", { fills: [{ type: "GRADIENT_LINEAR", opacity: 0.4, gradientStops }] });
  file.page.children = [frame];
  await relink();
  expect((frame as FrameNode).fills).toEqual([
    {
      type: "GRADIENT_LINEAR",
      opacity: 0.4,
      gradientStops: [stop(0, red), stop(1, blue, here("color/neutral/50"))],
    },
  ]);
});

test("a variable that throws when read is listed, and the rest still move", async () => {
  file.page.children = [
    file.layer("FRAME", { boundVariables: { width: { type: "VARIABLE_ALIAS", id: "broken" } } }),
    file.layer("FRAME", binding()),
  ];
  const port = file.port();
  const read = port.variables.getVariableByIdAsync;
  port.variables.getVariableByIdAsync = async (id) => {
    if (id === "broken") throw new Error("no access");
    return read(id);
  };
  expect((await scan(port))!.plan).toMatchObject({ variables: 1, unmatched: [{ name: "broken" }] });
});

test("a layer deleted before its turn doesn't stop the others", async () => {
  const [gone, good] = [file.layer("FRAME", { name: "Gone", ...binding() }), file.layer("FRAME", binding())];
  const text = file.textLayer([{ characters: "Hi", textStyleId: oldStyle("Body/MD") }], "Gone text");
  file.page.children = [gone, text, good];
  const { move } = (await scan(file.port()))!;
  const removed = () => {
    throw new Error("node does not exist");
  };
  for (const node of [gone, text]) {
    for (const key of ["name", "type"]) Object.defineProperty(node, key, { get: removed });
    Object.assign(node, { setBoundVariable: removed, setRangeTextStyleIdAsync: removed, getStyledTextSegments: removed });
  }
  const { moved, failures } = await move();
  expect([moved, failures.map(({ layer }) => layer)]).toEqual([1, ["Gone", "Gone text"]]);
});

test("a file with other variables but no Big Sis isn't ready", async () => {
  const other = new FakePage();
  other.here.createVariable("ink", other.here.createVariableCollection("Theirs"), "COLOR");
  expect((await scan(other.port()))!.plan.ready).toBe(false);
});

test("a scan nobody waits for any more stops", async () => {
  file.page.children = Array.from({ length: 1000 }, () => file.layer("FRAME", binding()));
  let asked = 0;
  expect(await scan(file.port(), () => ++asked > 1)).toBeUndefined();
  expect(asked).toBe(2);
});

test("a collection with one mode has nothing to choose, so it isn't listed", async () => {
  const other = file.old.createVariableCollection("Theirs");
  file.page.children = [file.layer("FRAME", { modes: { [other.id]: other.modes[0]!.modeId } })];
  expect((await relink()).plan).toMatchObject({ modes: 0, unmatched: [] });
});

test("the fingerprint also covers links with no match", async () => {
  const one = oldExtra("one", "FLOAT");
  const two = oldExtra("two", "FLOAT");
  const frame = file.layer("FRAME", { boundVariables: { width: alias(one) } }) as FrameNode;
  file.page.children = [frame];
  const before = (await scan(file.port()))!.fingerprint;
  frame.setBoundVariable("width", two);
  expect((await scan(file.port()))!.fingerprint).not.toBe(before);
});

test("a layer that fails twice in the same way is named once", async () => {
  const bound = { itemSpacing: alias(old("space/4")), width: alias(old("space/5")) };
  file.page.children = [file.layer("FRAME", { name: "Bad", boundVariables: bound })];
  file.refuse = ["Bad"];
  expect((await relink()).failures).toHaveLength(1);
});

test("a word in italics stays in italics", async () => {
  file.text.fonts.push({ family: "Inter", style: "Italic" });
  const [run] = boldWord("Italic");
  const text = file.textLayer([{ ...run!, textStyleOverrides: [{ type: "SEMANTIC_ITALIC" }] }]);
  file.page.children = [text];
  expect((await relink()).failures).toEqual([]);
  expect(text.getStyledTextSegments(["fontName"])[0]!.fontName.style).toBe("Italic");
});
