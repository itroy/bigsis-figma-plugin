import { copy } from "../copy";
import { el, setValue } from "../dom";
import { errorFor } from "../field";
import type { MakeSection } from "../section";

const PREFIX = "color.brand.primary.";

/** The header: the panel's name on the brand colour, with its ramp underneath. */
export const header: MakeSection = () => {
  const title = el("h1", {}, copy.heading);
  const ramp = el("div", { class: "ramp", "aria-hidden": "true" });
  const node = el("header", { class: "header" }, title, ramp);
  return {
    node,
    update({ output, settings }) {
      if (!output || !settings) return;
      const steps = [...output.primitives]
        .filter(([path]) => path.startsWith(PREFIX))
        .map(([path, token]) => ({ step: path.slice(PREFIX.length), hex: String(token.$value) }));
      const hexAt = (wanted: string) => steps.find(({ step }) => step === wanted)?.hex ?? "";
      // White text is readable on 600 in every ramp, because steps keep their lightness.
      document.body.style.setProperty("--brand", hexAt("600"));
      document.body.style.setProperty("--brand-mid", hexAt("400"));
      node.style.setProperty("--display-font", JSON.stringify(settings.fonts.display));
      ramp.replaceChildren(
        ...steps.map(({ step, hex }) => {
          const chosen = hex === settings.brandColour.toUpperCase();
          const tone = Number(step) >= 500 ? "dark" : "light";
          const bar = el("span", { class: `step ${tone}${chosen ? " chosen" : ""}`, title: hex }, step);
          bar.style.background = hex;
          return bar;
        }),
      );
    },
  };
};

export const brandColour: MakeSection = (session) => {
  const edit = (value: string) => session.edit({ brandColour: value.trim() });
  const hex = el("input", {
    id: "brandColour",
    class: "input mono",
    type: "text",
    maxlength: 7,
    spellcheck: "false",
    autocomplete: "off",
    oninput: () => edit(/^[0-9a-f]{6}$/i.test(hex.value) ? `#${hex.value}` : hex.value),
    onblur: () => setValue(hex, session.state.settings?.brandColour.toUpperCase() ?? ""),
  });
  const picker = el("input", {
    class: "swatch-picker",
    type: "color",
    "aria-label": copy.brandColour,
    oninput: () => edit(picker.value.toUpperCase()),
  });
  const error = errorFor("brandColour", hex);
  const node = el(
    "section",
    { class: "section" },
    el(
      "div",
      { class: "row" },
      el("label", { for: "brandColour" }, copy.brandColour),
      el("div", { class: "colour-field" }, picker, hex),
    ),
    error.node,
  );
  return {
    node,
    update(state) {
      if (!state.settings) return;
      const { brandColour } = state.settings;
      setValue(hex, brandColour.toUpperCase());
      if (/^#[0-9a-f]{6}$/i.test(brandColour)) setValue(picker, brandColour.toLowerCase());
      error.update(state.error);
    },
  };
};
