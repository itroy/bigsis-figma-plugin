import { DEFAULT_SETTINGS, generate } from "../../generator";
import { findAliases, type TokenMap } from "../../generator/tokens";
import { copy } from "../copy";
import { el } from "../dom";
import type { MakeSection } from "../section";

/** One style per font setting, large to small. */
const SAMPLES = ["Heading/LG", "Body/MD", "Code"];
const SIZE = "font.size.";

const resolve = (alias: string, tokens: TokenMap) => tokens.get(findAliases(alias)[0] ?? "")?.$value;

/** Each font setting at its real size and line height. */
export const specimen: MakeSection = () => {
  const defaults = generate(DEFAULT_SETTINGS).primitives;
  const card = el("div", { class: "specimen" });
  const rounded = el("p", { class: "note figures" });
  const node = el("section", { class: "section joined" }, card, el("p", { class: "note" }, copy.rounding), rounded);

  return {
    node,
    update({ output, settings }) {
      if (!output || !settings) return;
      card.replaceChildren(
        ...SAMPLES.map((name) => {
          const style = output.textStyles.find((candidate) => candidate.name === name)!;
          const family = String(resolve(style.fontFamily, output.primitives));
          const size = Number(resolve(style.fontSize, output.primitives));
          const lineHeight = Number(resolve(style.lineHeight, output.primitives));
          const weight = resolve(style.fontWeight, output.primitives) === "Medium" ? 500 : 400;
          const line = el("div", { class: "specimen-line" }, el("span", { class: "specimen-text" }, family));
          line.append(el("span", { class: "specimen-size" }, `${size}/${lineHeight}`));
          Object.assign(line.style, { height: `${lineHeight}px`, lineHeight: `${lineHeight}px` });
          const text = line.firstElementChild as HTMLElement;
          const generic = name === "Code" ? "monospace" : "sans-serif";
          Object.assign(text.style, {
            fontFamily: `${JSON.stringify(family)}, ${generic}`,
            fontSize: `${size}px`,
            fontWeight: String(weight),
          });
          return line;
        }),
      );

      const changes = [...output.primitives].flatMap(([path, token]) => {
        if (!path.startsWith(SIZE)) return [];
        const exact = (Number(defaults.get(path)!.$value) * settings.baseline) / DEFAULT_SETTINGS.baseline;
        return exact === token.$value ? [] : [`${exact} → ${token.$value}`];
      });
      rounded.hidden = changes.length === 0;
      rounded.textContent = changes.join("   ");
    },
  };
};
