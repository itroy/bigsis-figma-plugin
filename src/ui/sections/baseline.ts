import { BASELINES } from "../../generator";
import { copy } from "../copy";
import { el } from "../dom";
import type { MakeSection } from "../section";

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
  const node = el(
    "fieldset",
    { class: "section" },
    el("legend", {}, copy.baselineUnit),
    el("div", { class: "segments" }, ...options.map((option) => option.node)),
  );
  return {
    node,
    update({ settings }) {
      for (const { baseline, input } of options) input.checked = settings?.baseline === baseline;
    },
  };
};
