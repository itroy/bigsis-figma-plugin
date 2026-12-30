import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { DEFAULT_SETTINGS } from "../../src/generator";
import { createController } from "../../src/plugin/controller";
import type { RelinkPort } from "../../src/relink/relink";
import type { ToPanel, ToPlugin } from "../../src/plugin/messages";
import { countChanges, createSession } from "../../src/ui/session";
import { FakePage } from "../support/fake-page";
import { FakeText } from "../support/fake-text";
import { FakeVariables } from "../support/fake-variables";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

/** The real session and controller, joined as Figma joins them. */
async function open(variables = new FakeVariables()) {
  const sent: ToPlugin[] = [];
  const data = new Map<string, string>();
  const controller = createController({
    ...new FakePage(variables).port(),
    variables: variables as unknown as RelinkPort["variables"],
    text: new FakeText(variables),
    root: {
      getSharedPluginData: (_: string, key: string) => data.get(key) ?? "",
      setSharedPluginData: (_: string, key: string, value: string) => void data.set(key, value),
    },
    post: (message) => session.receive(structuredClone(message)),
    commitUndo: () => {},
  });
  const session = createSession(
    (message) => {
      sent.push(message);
      void controller.receive(structuredClone(message));
    },
    () => {},
  );
  const settle = () => vi.advanceTimersByTimeAsync(1000);
  session.start();
  await settle();
  return { session, sent, settle, variables };
}
const previews = (sent: ToPlugin[]) => sent.filter((message) => message.type === "preview");

test("opens with the settings and a preview of everything", async () => {
  const { session, variables } = await open();
  const { settings, plan, busy } = session.state;
  expect(settings).toEqual(DEFAULT_SETTINGS);
  expect(busy).toBeUndefined();
  expect(countChanges(plan!).created).toBeGreaterThan(400);
  expect(session.canApply()).toBe(true);
  expect(variables.writes).toBe(0);
});

test("quick edits make one preview, and Apply waits for it", async () => {
  const { session, sent, settle } = await open();
  const before = previews(sent).length;
  session.edit({ brandColour: "#111111" });
  session.edit({ brandColour: "#222222" });
  session.edit({ brandColour: "#4A63F0" });
  expect(session.canApply()).toBe(false);
  await settle();
  expect(previews(sent).length).toBe(before + 1);
  expect(previews(sent).at(-1)).toMatchObject({ settings: { brandColour: "#4A63F0" } });
  expect(session.canApply()).toBe(true);
});

test("an old preview is ignored", async () => {
  const { session } = await open();
  const old: ToPanel = { type: "preview", id: 1, plan: session.state.plan!, unsaved: false };
  session.edit({ baseline: 18 });
  session.receive(old);
  expect(session.canApply()).toBe(false);
  expect(session.state.busy).toBe("previewing");
});

test("bad input blocks Apply, keeps the last good output and asks for no preview", async () => {
  const { session, sent, settle } = await open();
  const { output } = session.state;
  const before = sent.length;
  session.edit({ brandColour: "#4A6" });
  await settle();
  expect(session.state.error?.setting).toBe("brandColour");
  expect(session.state.output).toBe(output);
  expect(session.state.busy).toBeUndefined();
  expect(session.canApply()).toBe(false);
  expect(sent.length).toBe(before);

  session.edit({ brandColour: "#4A63F0" });
  await settle();
  expect(session.state.error).toBeUndefined();
  expect(session.canApply()).toBe(true);
});

test("a width that is too narrow gives the smallest that works", async () => {
  const { session } = await open();
  session.edit({ viewports: { ...DEFAULT_SETTINGS.viewports, Mobile: 50 } });
  expect(session.state.error).toMatchObject({ setting: "viewports.Mobile", minimum: 84 });
});

test("applying empties the plan; changing a setting fills it again", async () => {
  const { session, settle, variables } = await open();
  session.apply();
  expect(session.state.busy).toBe("applying");
  expect(session.canApply()).toBe(false);
  await settle();
  expect(session.state.busy).toBeUndefined();
  expect(session.state.result).toEqual({ skippedModes: [], failures: [] });
  expect(countChanges(session.state.plan!)).toEqual({ changed: 0, created: 0, unused: 0 });
  expect(session.canApply()).toBe(false);
  expect(variables.value("Primitives", "space/6", "Value")).toBe(24);

  session.edit({ brandColour: "#4A63F0" });
  expect(session.state.result).toBeUndefined();
  await settle();
  expect(countChanges(session.state.plan!)).toEqual({ changed: 55, created: 0, unused: 0 });
});

test("a colour can be set by hand and made automatic again, even after a bad one", async () => {
  const { session, settle } = await open();
  const muted = () => session.state.output!.brandColours.muted;
  session.edit({ slotColours: { muted: "#123456" } });
  expect(muted()).toBe("#123456");
  session.edit({ slotColours: { muted: "#12" } });
  expect(session.state.error?.setting).toBe("slotColours.muted");
  session.edit({ slotColours: {} });
  expect(session.state.error).toBeUndefined();
  expect(muted()).toBe("#846A92");
  await settle();
  session.edit({ brandColour: "#2563EB" });
  expect(muted()).toBe("#59709D");
});

test("a rename counts as one change", async () => {
  const { session, settle, variables } = await open();
  session.apply();
  await settle();
  variables.find("Grid", "grid/count").name = "grid/columns";
  session.edit({});
  await settle();
  expect(countChanges(session.state.plan!)).toEqual({ changed: 1, created: 0, unused: 0 });
  expect(session.canApply()).toBe(true);
});

test("if the file changed before Apply, the panel says so and waits for another press", async () => {
  const { session, settle, variables } = await open();
  variables.createVariableCollection("Primitives");
  variables.writes = 0;
  session.apply();
  await settle();
  expect(session.state.fileChanged).toBe(true);
  expect(variables.writes).toBe(0);
  expect(session.canApply()).toBe(true);
});

test("an error from the plugin is kept, and the next edit recovers", async () => {
  const { session, settle } = await open();
  session.edit({ baseline: 30 });
  session.receive({ type: "error", message: "file is busy" });
  expect(session.state).toMatchObject({ failure: "file is busy", busy: undefined });
  expect(session.canApply()).toBe(false);
  session.edit({ baseline: 36 });
  await settle();
  expect(session.state.failure).toBeUndefined();
  expect(session.canApply()).toBe(true);
});

test("the font families reach the panel and survive an edit", async () => {
  const { session, settle } = await open();
  session.edit({ baseline: 18 });
  await settle();
  expect(session.state.families).toEqual(["Inter", "JetBrains Mono", "Regular Only", "Roboto"]);
});

test("text styles count as new, and a missing weight doesn't hold Apply back", async () => {
  const { session, settle } = await open();
  const { plan } = session.state;
  expect(countChanges(plan!).created).toBe(plan!.created.length + plan!.newModes.length + 18);
  session.edit({ fonts: { ...DEFAULT_SETTINGS.fonts, display: "Regular Only" } });
  await settle();
  expect(session.canApply()).toBe(true);
  session.apply();
  await settle();
  expect(session.state.plan!.textStyles.missing[0]).toMatchObject({ name: "Display/LG", weight: "Bold" });
  expect(session.canApply()).toBe(false);
});

test("on a plan with one mode, Apply finishes, and a hidden mode's width can still be saved", async () => {
  const { session, settle } = await open(new FakeVariables({ modeLimit: 1 }));
  session.apply();
  await settle();
  expect(session.state.result?.skippedModes).toHaveLength(4);
  expect(countChanges(session.state.plan!).created).toBe(0);
  expect(session.canApply()).toBe(false);

  session.edit({ viewports: { ...DEFAULT_SETTINGS.viewports, Wide: 2560 } });
  await settle();
  expect(session.canApply()).toBe(true);
  session.apply();
  await settle();
  expect(session.canApply()).toBe(false);
});

test("an error about an older edit doesn't block the current one", async () => {
  const { session, settle } = await open();
  session.edit({ baseline: 30 });
  session.receive({ type: "error", id: 1, message: "file was busy" });
  await settle();
  expect(session.state.failure).toBeUndefined();
  expect(session.canApply()).toBe(true);
});

test("after a failed Apply the panel shows what is left, and Apply tries again", async () => {
  const { session, settle, variables } = await open();
  const read = variables.getLocalVariablesAsync;
  let reads = 0;
  // The fourth read comes after the preview was checked, so in the middle of applying.
  variables.getLocalVariablesAsync = async () => {
    if (++reads === 4) throw new Error("file is busy");
    return read();
  };
  session.apply();
  await settle();
  expect(session.state.failure).toBe("file is busy");
  expect(session.canApply()).toBe(true);
  session.apply();
  await settle();
  expect(session.state.failure).toBeUndefined();
  expect(session.canApply()).toBe(false);
  expect(variables.value("Primitives", "space/6", "Value")).toBe(24);
});

test("an edit made while applying doesn't hide what went wrong", async () => {
  const { session, settle } = await open(new FakeVariables({ refuse: ["space/4"] }));
  session.apply();
  session.edit({ brandColour: "#4A63F0" });
  await settle();
  expect(session.state.result?.failures).toMatchObject([{ name: "space/4" }]);
  expect(session.state.settings?.brandColour).toBe("#4A63F0");
  expect(session.canApply()).toBe(true);
});

test("an ordinary preview doesn't say the file changed", async () => {
  const { session, settle } = await open();
  session.edit({ baseline: 30 });
  await settle();
  expect(session.state.fileChanged).toBeFalsy();
});

test("the panel's own choices reach no file, and survive edits, bad input and Apply", async () => {
  const { session, sent, settle } = await open();
  expect(session.state.look).toEqual({ scale: "primary", grid: "primary" });
  const before = sent.length;
  session.show({ scale: "zany" });
  session.show({ grid: "muted" });
  await settle();
  expect(sent.length).toBe(before);
  expect(session.canApply()).toBe(true);

  const look = { scale: "zany", grid: "muted" };
  session.edit({ baseline: 30 });
  expect(session.state.look).toEqual(look);
  session.edit({ brandColour: "#12" });
  expect(session.state.look).toEqual(look);
  session.edit({ brandColour: "#4A63F0" });
  await settle();
  session.apply();
  await settle();
  expect(session.state.look).toEqual(look);
});
