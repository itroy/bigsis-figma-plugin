import { expect, test } from "vitest";
import {
  DEFAULT_SETTINGS,
  SettingError,
  validateSettings,
  type Settings,
} from "../../src/generator/settings";

const withSetting = (change: object) => ({ ...DEFAULT_SETTINGS, ...change }) as Settings;
const { fonts, slotColours, viewports } = DEFAULT_SETTINGS;

test("defaults match the spec's panel settings table", () => {
  expect(DEFAULT_SETTINGS).toEqual({
    brandColour: "#9D48C3",
    slotColours: { complementary: "#E8C22E", muted: "#846A92", flipped: "#62B73C", zany: "#C2E32A" },
    baseline: 24,
    fonts: { display: "Inter", body: "Inter", mono: "JetBrains Mono" },
    viewports: { Mobile: 412, Tablet: 768, Desktop: 1440, Wide: 1920 },
  });
  expect(() => validateSettings(DEFAULT_SETTINGS)).not.toThrow();
});

test("a lowercase brand colour is accepted", () => {
  expect(() => validateSettings(withSetting({ brandColour: "#9d48c3" }))).not.toThrow();
});

test.each([
  ["brandColour", { brandColour: "#FFF" }],
  ["brandColour", { brandColour: "9D48C3" }],
  ["brandColour", { brandColour: "" }],
  ["slotColours.muted", { slotColours: { ...slotColours, muted: "#FFF" } }],
  ["slotColours.complementary", { slotColours: undefined }],
  ["baseline", { baseline: 20 }],
  ["fonts.body", { fonts: { ...fonts, body: "  " } }],
  ["viewports.Tablet", { viewports: { ...viewports, Tablet: 768.5 } }],
  ["viewports.Mobile", { viewports: { ...viewports, Mobile: 0 } }],
  ["viewports.Wide", { viewports: { ...viewports, Wide: NaN } }],
])("a bad %s is named in the error (%j)", (setting, change) => {
  const run = () => validateSettings(withSetting(change));
  expect(run).toThrow(SettingError);
  expect(run).toThrow(expect.objectContaining({ setting }));
});

test.each([
  ["brandColour", { brandColour: undefined }],
  ["baseline", { baseline: "24" }],
  ["fonts.display", { fonts: undefined }],
  ["fonts.mono", { fonts: { display: "Inter", body: "Inter" } }],
  ["viewports.Mobile", { viewports: null }],
])("a missing %s is named, not a TypeError (%j)", (setting, change) => {
  expect(() => validateSettings(withSetting(change))).toThrow(expect.objectContaining({ setting }));
});
