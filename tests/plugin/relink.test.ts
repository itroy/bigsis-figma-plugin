import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { DEFAULT_SETTINGS, generate } from "../../src/generator";
import { createController } from "../../src/plugin/controller";
import type { ToPanel } from "../../src/plugin/messages";
import { applyFile } from "../../src/sync/file";
import { createRelinkSession } from "../../src/ui/relink-session";
import { alias, FakePage } from "../support/fake-page";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

/** The real relink tab and controller, joined as Figma joins them. */
async function open() {
  const file = new FakePage();
  const tokens = generate(DEFAULT_SETTINGS);
  await applyFile({ variables: file.old, text: file.oldText }, tokens, file.oldText.fonts);
  await applyFile({ variables: file.here, text: file.text }, tokens, file.text.fonts);
  const frame = (name: string) =>
    file.layer("FRAME", {
      name,
      boundVariables: { itemSpacing: alias(file.old.find("Primitives", "space/4")) },
    }) as FrameNode;
  file.page.children = [frame("One"), frame("Two")];
  const posted: ToPanel[] = [];
  let undoSteps = 0;
  const port = file.port();
  const controller = createController({
    ...port,
    root: { getSharedPluginData: () => "", setSharedPluginData: () => {} },
    post: (message) => {
      posted.push(structuredClone(message));
      session.receive(structuredClone(message));
    },
    commitUndo: () => void undoSteps++,
  });
  const session = createRelinkSession(
    (message) => void controller.receive(structuredClone(message)),
    () => {},
  );
  const settle = () => vi.advanceTimersByTimeAsync(1000);
  const select = async (...layers: SceneNode[]) => {
    file.page.selection = layers;
    controller.selectionChanged();
    await settle();
  };
  return { file, frame, port, posted, session, controller, settle, select, undoSteps: () => undoSteps };
}

test("opening the tab shows what would move; pressing moves it in one undo step", async () => {
  const { file, session, settle, undoSteps } = await open();
  expect(session.state.plan).toBeUndefined();
  session.open();
  expect([session.state.busy, session.canRelink()]).toEqual(["scanning", false]);
  await settle();
  expect(session.state.plan).toMatchObject({ variables: 2, selected: 0 });
  expect([file.writes, undoSteps()]).toEqual([0, 0]);

  session.relink();
  await settle();
  expect(session.state).toMatchObject({ result: { moved: 2, failures: [] }, plan: { variables: 0 } });
  expect([session.canRelink(), undoSteps()]).toEqual([false, 1]);
});

test("the preview follows the selection, but only while the tab is open", async () => {
  const { file, posted, session, settle, select } = await open();
  await select(file.page.children[0]!);
  expect(posted).toEqual([]);
  session.open();
  await settle();
  expect(session.state.plan).toMatchObject({ selected: 1, variables: 1 });
  await select();
  expect(session.state.plan).toMatchObject({ selected: 0, variables: 2 });
  session.close();
  await settle();
  const before = posted.length;
  await select(file.page.children[0]!);
  expect(posted.length).toBe(before);
});

test("selecting quickly scans once for the last selection", async () => {
  const { file, posted, session, settle, controller } = await open();
  session.open();
  await settle();
  const before = posted.length;
  for (const layer of file.page.children) {
    file.page.selection = [layer];
    controller.selectionChanged();
  }
  await settle();
  expect(posted.length).toBe(before + 1);
});

test("if the layers changed since the preview, nothing moves and a new preview comes back", async () => {
  const { file, frame, session, settle } = await open();
  session.open();
  await settle();
  file.page.children.push(frame("Three"));
  session.relink();
  await settle();
  expect(file.writes).toBe(0);
  expect(session.state).toMatchObject({ changed: true, plan: { variables: 3 } });
  session.relink();
  await settle();
  expect(session.state).toMatchObject({ changed: false, result: { moved: 3 } });
});

test("a press meant for an older preview does nothing", async () => {
  const { file, session, settle, select, controller } = await open();
  session.open();
  await settle();
  const { id } = session.state;
  await select(file.page.children[0]!);
  await controller.receive({ type: "relink", id: id! });
  expect(file.writes).toBe(0);
});

test("the result stays until the selection changes", async () => {
  const { file, session, settle, select } = await open();
  session.open();
  await settle();
  session.relink();
  await settle();
  expect(session.state.result?.moved).toBe(2);
  await select(file.page.children[0]!);
  expect(session.state.result).toBeUndefined();
});

test("an error shows on this tab, and the next preview clears it", async () => {
  const { port, session, settle, select } = await open();
  const read = port.variables.getLocalVariablesAsync;
  port.variables.getLocalVariablesAsync = async () => {
    throw new Error("file is busy");
  };
  session.open();
  await settle();
  expect(session.state).toEqual({ open: true, failure: "file is busy" });
  expect(session.canRelink()).toBe(false);
  port.variables.getLocalVariablesAsync = read;
  await select();
  expect(session.state.failure).toBeUndefined();
  expect(session.canRelink()).toBe(true);
});

/** Makes every read of the file slow, as a big page would. */
function slow(port: Awaited<ReturnType<typeof open>>["port"], ms: number) {
  const read = port.variables.getLocalVariablesAsync;
  let scans = 0;
  port.variables.getLocalVariablesAsync = async () => {
    scans++;
    await new Promise((resolve) => setTimeout(resolve, ms));
    return read();
  };
  return () => scans;
}

test("selection changes don't pile up behind a slow scan, and closing the tab stops them", async () => {
  const { port, posted, session, controller, settle } = await open();
  const reads = slow(port, 3000);
  session.open();
  for (let i = 0; i < 10; i++) {
    controller.selectionChanged();
    await settle();
  }
  session.close();
  await vi.advanceTimersByTimeAsync(60_000);
  // Each scan reads the variables twice.
  expect(reads()).toBeLessThanOrEqual(4);
  expect(posted.length).toBeLessThanOrEqual(1);
});

test("layers that failed stay listed when the selection changes", async () => {
  const { file, session, settle, select } = await open();
  file.refuse = ["One"];
  session.open();
  await settle();
  session.relink();
  await vi.advanceTimersByTimeAsync(0);
  await select(file.page.children[0]!);
  expect(session.state.result).toBeUndefined();
  expect(session.state.failures).toEqual([{ layer: "One", message: "in set: refused" }]);
  session.relink();
  expect(session.state.failures).toBeUndefined();
});

test("a press that breaks off can still be undone", async () => {
  const { file, port, session, settle, undoSteps } = await open();
  file.page.children = [file.textLayer([{ characters: "Hi", boundVariables: { fontSize: alias(file.old.find("Primitives", "font/size/md")) } }])];
  session.open();
  await settle();
  const read = port.variables.getLocalVariablesAsync;
  let reads = 0;
  port.variables.getLocalVariablesAsync = async () => {
    // The press reads twice to check and then moves; the look afterwards fails.
    if (++reads > 2) throw new Error("file is busy");
    return read();
  };
  session.relink();
  await settle();
  expect(undoSteps()).toBe(1);
  expect(session.state.failure).toBe("file is busy");
});

test("pressing the open tab looks again, for example after an undo", async () => {
  const { file, frame, session, settle } = await open();
  session.open();
  await settle();
  file.page.children.push(frame("Three"));
  session.open();
  await settle();
  expect(session.state.plan?.variables).toBe(3);
});
