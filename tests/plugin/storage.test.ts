import { expect, test } from "vitest";
import { DEFAULT_SETTINGS } from "../../src/generator";
import { loadSettings, saveSettings, type DataHost } from "../../src/plugin/storage";

function fakeRoot(saved = ""): DataHost & { saved: string } {
  const root = {
    saved,
    getSharedPluginData: () => root.saved,
    setSharedPluginData: (_namespace: string, _key: string, value: string) => {
      root.saved = value;
    },
  };
  return root;
}
const custom = { ...DEFAULT_SETTINGS, brandColour: "#4A63F0", baseline: 18 as const };

test("a new file opens with the defaults", () => {
  expect(loadSettings(fakeRoot())).toEqual(DEFAULT_SETTINGS);
});

test("settings survive a round trip", () => {
  const root = fakeRoot();
  saveSettings(root, custom);
  expect(loadSettings(root)).toEqual(custom);
});

test.each(["not json", "null", "[]", '"text"', '{"version":1}'])("%s falls back to the defaults", (saved) => {
  expect(loadSettings(fakeRoot(saved))).toEqual(DEFAULT_SETTINGS);
});

test("settings saved before the other brand colours existed keep everything else", () => {
  const { slotColours: _slotColours, ...earlier } = custom;
  expect(loadSettings(fakeRoot(JSON.stringify({ version: 1, settings: earlier })))).toEqual(custom);
});

test("only the broken parts go back to their defaults", () => {
  const settings = {
    ...custom,
    brandColour: "blue",
    slotColours: { muted: "#123456", zany: "green" },
    fonts: { display: "Roboto", body: "" },
    viewports: { ...custom.viewports, Mobile: 393, Wide: -1 },
  };
  expect(loadSettings(fakeRoot(JSON.stringify({ version: 1, settings })))).toEqual({
    brandColour: "#9D48C3",
    slotColours: { ...DEFAULT_SETTINGS.slotColours, muted: "#123456" },
    baseline: 18,
    fonts: { display: "Roboto", body: "Inter", mono: "JetBrains Mono" },
    viewports: { ...DEFAULT_SETTINGS.viewports, Mobile: 393 },
  });
});

test("a saved width too narrow for its grid goes back to its default", () => {
  const settings = { ...custom, viewports: { ...custom.viewports, Mobile: 10, Wide: 2560 } };
  expect(loadSettings(fakeRoot(JSON.stringify({ version: 1, settings })))).toEqual({
    ...custom,
    viewports: { ...custom.viewports, Wide: 2560 },
  });
});
