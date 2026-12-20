import { expect, test } from "vitest";
import { DEFAULT_SETTINGS } from "../../src/generator";
import { createController } from "../../src/plugin/controller";
import type { RelinkPort } from "../../src/relink/relink";
import type { ToPanel } from "../../src/plugin/messages";
import { FakePage } from "../support/fake-page";
import { FakeText } from "../support/fake-text";
import { FakeVariables } from "../support/fake-variables";

function open(variables = new FakeVariables()) {
  const text = new FakeText(variables);
  const posted: ToPanel[] = [];
  const data = new Map<string, string>();
  let undoSteps = 0;
  const root = {
    getSharedPluginData: (_: string, key: string) => data.get(key) ?? "",
    setSharedPluginData: (_: string, key: string, value: string) => void data.set(key, value),
  };
  const { receive } = createController({
    ...new FakePage(variables).port(),
    variables: variables as unknown as RelinkPort["variables"],
    text,
    root,
    post: (message) => void posted.push(structuredClone(message)),
    commitUndo: () => void undoSteps++,
  });
  return { variables, text, posted, data, root, receive, undoSteps: () => undoSteps };
}
const blue = { ...DEFAULT_SETTINGS, brandColour: "#4A63F0" };

test("opening sends the settings; previewing writes nothing", async () => {
  const { receive, posted, variables, data } = open();
  await receive({ type: "ready" });
  await receive({ type: "preview", id: 1, settings: blue });
  expect(posted[0]).toEqual({ type: "init", settings: DEFAULT_SETTINGS });
  expect(posted[1]).toEqual({
    type: "fonts",
    families: ["Inter", "JetBrains Mono", "Regular Only", "Roboto"],
  });
  expect(posted[2]).toMatchObject({ type: "preview", id: 1 });
  expect([variables.writes, data.size]).toEqual([0, 0]);
});

test("applying writes the previewed settings, saves them and makes one undo step", async () => {
  const { receive, posted, variables, undoSteps } = open();
  await receive({ type: "preview", id: 1, settings: blue });
  await receive({ type: "apply", id: 1 });
  expect(variables.value("Primitives", "space/6", "Value")).toBe(24);
  expect(posted.at(-1)).toMatchObject({
    type: "applied",
    id: 1,
    plan: { created: [], changed: [] },
    skippedModes: [],
    failures: [],
  });
  expect(undoSteps()).toBe(1);
  await receive({ type: "ready" });
  expect(posted.at(-2)).toEqual({ type: "init", settings: blue });
});

test("only the latest preview can be applied", async () => {
  const { receive, variables } = open();
  await receive({ type: "apply", id: 1 });
  await receive({ type: "preview", id: 1, settings: blue });
  await receive({ type: "preview", id: 2, settings: DEFAULT_SETTINGS });
  await receive({ type: "apply", id: 1 });
  expect(variables.writes).toBe(0);
});

test("if the file changed since the preview, a new preview comes back and nothing is written", async () => {
  const { receive, posted, variables, data } = open();
  await receive({ type: "preview", id: 1, settings: blue });
  const own = variables.createVariableCollection("Primitives");
  variables.createVariable("my/own", own, "FLOAT");
  variables.writes = 0;

  await receive({ type: "apply", id: 1 });
  expect(posted.at(-1)).toMatchObject({ type: "preview", id: 1, plan: { unused: [{ name: "my/own" }] } });
  expect([variables.writes, data.size]).toEqual([0, 0]);

  await receive({ type: "apply", id: 1 });
  expect(posted.at(-1)).toMatchObject({ type: "applied" });
});

test("modes the file's plan doesn't allow are passed on", async () => {
  const { receive, posted } = open(new FakeVariables({ modeLimit: 1 }));
  await receive({ type: "preview", id: 1, settings: blue });
  await receive({ type: "apply", id: 1 });
  expect(posted.at(-1)).toMatchObject({ skippedModes: [{ collection: "Semantic", mode: "Dark" }, {}, {}, {}] });
});

test("an unexpected error reaches the panel, and the next request still works", async () => {
  const { receive, posted, variables, root, undoSteps } = open();
  const read = variables.getLocalVariablesAsync;
  variables.getLocalVariablesAsync = async () => {
    throw new Error("file is busy");
  };
  await receive({ type: "preview", id: 1, settings: blue });
  expect(posted.at(-1)).toEqual({ type: "error", id: 1, message: "file is busy" });

  variables.getLocalVariablesAsync = read;
  root.setSharedPluginData = () => {
    throw new Error("cannot save");
  };
  await receive({ type: "preview", id: 2, settings: blue });
  await receive({ type: "apply", id: 2 });
  // Much was written, so it can be undone, and the plan shows what is left.
  expect(posted.at(-1)).toMatchObject({
    type: "error",
    id: 2,
    message: "cannot save",
    retry: { plan: { created: [] }, unsaved: true },
  });
  expect(undoSteps()).toBe(1);
  expect(variables.value("Primitives", "space/6", "Value")).toBe(24);
});

test("messages are handled one at a time, in order", async () => {
  const { receive, posted } = open();
  await Promise.all([
    receive({ type: "preview", id: 1, settings: blue }),
    receive({ type: "apply", id: 1 }),
    receive({ type: "preview", id: 2, settings: blue }),
  ]);
  expect(posted.map((message) => message.type)).toEqual(["preview", "applied", "preview"]);
  expect(posted[2]).toMatchObject({ plan: { created: [], changed: [] } });
});

test("applying also writes the text styles, and a missing weight blocks nothing", async () => {
  const { receive, posted, text } = open();
  const settings = { ...blue, fonts: { ...blue.fonts, display: "Regular Only" } };
  await receive({ type: "preview", id: 1, settings });
  // Seven Display styles and four Heading styles.
  const missing = [{ name: "Display/LG" }, ...Array(10).fill({})];
  expect(posted.at(-1)).toMatchObject({ plan: { textStyles: { missing } } });
  await receive({ type: "apply", id: 1 });
  expect(posted.at(-1)).toMatchObject({ type: "applied", failures: [], plan: { textStyles: { created: [] } } });
  expect(text.find("Body/MD").fontName.family).toBe("Inter");
});

test("a text style edited since the preview brings back a new preview", async () => {
  const { receive, posted, text } = open();
  await receive({ type: "preview", id: 1, settings: blue });
  await receive({ type: "apply", id: 1 });
  text.styles.length = 0;
  text.writes = 0;
  await receive({ type: "apply", id: 1 });
  expect(posted.at(-1)).toMatchObject({ type: "preview" });
  expect(text.writes).toBe(0);
});

test("modes that were refused are offered again when the panel reopens", async () => {
  const { receive, posted } = open(new FakeVariables({ modeLimit: 1 }));
  await receive({ type: "preview", id: 1, settings: blue });
  await receive({ type: "apply", id: 1 });
  expect(posted.at(-1)).toMatchObject({ plan: { newModes: [] } });
  await receive({ type: "ready" });
  await receive({ type: "preview", id: 1, settings: blue });
  expect(posted.at(-1)).toMatchObject({ plan: { newModes: [{ mode: "Dark" }, {}, {}, {}] } });
});
