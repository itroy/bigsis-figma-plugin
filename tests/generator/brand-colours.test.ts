import { expect, test } from "vitest";
import { DEFAULT_SETTINGS, generate } from "../../src/generator";
import { calculateSlots } from "../../src/generator/brand-colours";

// Hexes from the comparison Troy chose from.
test.each([
  ["purple", "#9D48C3", ["#E5C726", "#846A92", "#62B73C", "#C0E526"]],
  ["blue", "#2563EB", ["#E77929", "#59709D", "#DA9C14", "#CBF31D"]],
  ["red", "#DC2626", ["#1CE61C", "#A16861", "#23D9D9", "#1081F2"]],
  ["orange", "#F97316", ["#286DE7", "#C3947D", "#068CE9", "#1CF3E0"]],
  ["grey", "#6B7280", ["#867365", "#6F7277", "#948D7F", "#808665"]],
  ["black", "#000000", ["#000000", "#000000", "#FFFFFF", "#000000"]],
] as const)("%s gives the agreed colours", (_name, brand, [complementary, muted, flipped, zany]) => {
  expect(calculateSlots(brand)).toEqual({ complementary, muted, flipped, zany });
});

test("case makes no difference", () => {
  expect(calculateSlots("#9d48c3")).toEqual(calculateSlots("#9D48C3"));
});

const luminance = (hex: string) =>
  [0.2126, 0.7152, 0.0722].reduce((sum, weight, i) => {
    const c = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return sum + weight * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  }, 0);
const contrast = (a: string, b: string) => {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y) as [number, number];
  return (light + 0.05) / (dark + 0.05);
};

test("text on every calculated colour passes AA, whatever the brand colour", () => {
  const levels = ["00", "33", "66", "99", "BB", "DD", "FF"];
  const brands = levels.flatMap((r) => levels.flatMap((g) => levels.map((b) => `#${r}${g}${b}`)));
  const low: string[] = [];
  for (const brandColour of brands) {
    const { primitives, semantic } = generate({ ...DEFAULT_SETTINGS, brandColour });
    for (const mode of ["Light", "Dark"] as const) {
      const hex = (path: string): string => {
        const value = String((semantic[mode].get(path) ?? primitives.get(path))!.$value);
        return value.startsWith("{") ? hex(value.slice(1, -1)) : value;
      };
      for (const slot of ["complementary", "muted", "flipped", "zany"]) {
        const onSurface = contrast(hex(`brand.${slot}.fg`), hex(`brand.${slot}.surface`));
        const onFill = contrast(hex(`fg.on-brand-${slot}`), hex(`brand.${slot}.fill`));
        if (Math.min(onSurface, onFill) < 4.5) low.push(`${brandColour} ${slot} ${mode}`);
      }
    }
  }
  expect(low).toEqual([]);
});
