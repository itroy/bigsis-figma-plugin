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
async function relink() {
  const { plan, move } = await scan(file.port());
  return { plan, ...(await move()) };
}

test("earlier names lead to today's", () => {
  expect(namesHere("space/4")).toEqual(["space/4"]);
  expect(namesHere("color/brand/hero/500")).toEqual(["color/brand/hero/500", "color/brand/primary/500"]);
  expect(namesHere("color/brand/950")[1]).toBe("color/brand/primary/950");
  expect(namesHere("brand/hero/surface")[1]).toBe("brand/primary/surface");
  expect(namesHere("fg/on-brand-hero")[1]).toBe("fg/on-brand-primary");
});

test("scanning changes nothing and counts what would move", async () => {
  file.page.children = [
    file.layer("FRAME", {
      boundVariables: { itemSpacing: alias(old("space/4")), width: alias(here("space/5")) },
      fills: [solid(old("bg/canvas", "Semantic"))],
      children: [file.textLayer([{ characters: "Hi", textStyleId: oldStyle("Body/MD") }])],
    }),
  ];
  const { plan } = await scan(file.port());
  expect(plan).toEqual({
    ready: true,
    selected: 0,
    variables: 2,
    textStyles: 1,
    modes: 0,
    unmatched: [],
    copies: [],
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

test("modes set on the page count only when the whole page is relinked", async () => {
  Object.assign(file.page.explicitVariableModes, modeId(file.old, "Semantic", "Dark"));
  const frame = file.layer("FRAME");
  file.page.children = [frame];
  expect((await scan(file.port())).plan.modes).toBe(1);
  file.page.selection = [frame];
  expect((await scan(file.port())).plan.modes).toBe(0);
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
  expect((await scan(file.port())).plan).toMatchObject({ variables: 0, copies: ["Follows"] });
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
  expect((await scan(file.port())).plan.unmatched).toEqual([{ kind: "variable", name: "gone", count: 1 }]);
});

test("a file without Big Sis says so", async () => {
  const empty = new FakePage();
  expect((await scan(empty.port())).plan.ready).toBe(false);
});

test("the fingerprint changes when a link does", async () => {
  const frame = file.layer("FRAME", { boundVariables: { width: alias(old("space/4")) } }) as FrameNode;
  file.page.children = [frame];
  const before = (await scan(file.port())).fingerprint;
  expect((await scan(file.port())).fingerprint).toBe(before);
  frame.setBoundVariable("width", old("space/5"));
  expect((await scan(file.port())).fingerprint).not.toBe(before);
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
