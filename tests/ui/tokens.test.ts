import { expect, test } from "vitest";
import { BASELINES, DEFAULT_SETTINGS, generate } from "../../src/generator";
import { brandRamp, spacingSteps } from "../../src/ui/tokens";

test("a brand slot's ramp has its 11 steps in order, and holds the chosen colour", () => {
  const output = generate({ ...DEFAULT_SETTINGS, slotColours: { zany: "#AE6BFF" } });
  const ramp = brandRamp(output, "zany");
  expect(ramp.map(({ step }) => step)).toEqual(
    ["50", "100", "200", "300", "400", "500", "600", "700", "800", "900", "950"],
  );
  expect(ramp.filter(({ hex }) => hex === "#AE6BFF")).toHaveLength(1);
  expect(brandRamp(output, "primary").find(({ step }) => step === "500")?.hex).toBe("#9D48C3");
});

test("the spacing steps run from small to large and leave out the ones that never scale", () => {
  const steps = spacingSteps(generate(DEFAULT_SETTINGS));
  expect(steps[0]).toEqual({ name: "space/half", px: 2 });
  expect(steps[1]).toEqual({ name: "space/1", px: 4 });
  expect(steps.at(-1)).toEqual({ name: "space/40", px: 160 });
  expect(steps).toHaveLength(20);
  expect(steps.map(({ name }) => name)).not.toContain("space/px");
  expect(steps.map(({ px }) => px)).toEqual(steps.map(({ px }) => px).sort((a, b) => a - b));
});

test.each(BASELINES)("at baseline %i, space/6 is one baseline unit", (baseline) => {
  const steps = spacingSteps(generate({ ...DEFAULT_SETTINGS, baseline }));
  expect(steps.find(({ name }) => name === "space/6")?.px).toBe(baseline);
});
