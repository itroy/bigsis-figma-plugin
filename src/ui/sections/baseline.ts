import { BASELINES } from "../../generator";
import { copy } from "../copy";
import { el } from "../dom";
import type { MakeSection } from "../section";
import { spacingSteps } from "../tokens";

export const baselineUnit: MakeSection = (session) => {
  const options = BASELINES.map((baseline) => {
    const input = el("input", {
      type: "radio",
      name: "baseline",
      value: baseline,
      onchange: () => session.edit({ baseline }),
    });
    return { baseline, input, node: el("label", { class: "segment" }, input, el("span", {}, String(baseline))) };
  });
  const spacing = el("ul", { class: "spacing" });
  const node = el(
    "fieldset",
    { class: "section" },
    el("legend", {}, copy.baselineUnit),
    el("div", { class: "segments" }, ...options.map((option) => option.node)),
    spacing,
  );
  return {
    node,
    update({ settings, output }) {
      for (const { baseline, input } of options) input.checked = settings?.baseline === baseline;
      if (!settings || !output) return;
      const steps = spacingSteps(output);
      const largest = steps.at(-1)!.px;
      spacing.replaceChildren(
        ...steps.map(({ name, px }) => {
          const bar = el("span", { class: "spacing-bar", "aria-hidden": "true" });
          bar.style.setProperty("--share", String(px / largest));
          const unit = px === settings.baseline ? "unit" : undefined;
          return el("li", { class: unit }, el("span", {}, name), bar, el("b", {}, String(px)));
        }),
      );
    },
  };
};
