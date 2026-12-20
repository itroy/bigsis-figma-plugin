import { OTHER_SLOTS, type Settings } from "../../generator";
import { copy } from "../copy";
import { el, setValue } from "../dom";
import { errorFor } from "../field";
import type { MakeSection } from "../section";
import type { Session, SessionState } from "../session";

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

/** A swatch and a hex field for one colour setting. */
function colourField(
  setting: string,
  label: string,
  read: (settings: Settings) => string,
  edit: (colour: string) => void,
  session: Session,
) {
  const hex = el("input", {
    id: setting,
    class: "input mono",
    type: "text",
    maxlength: 7,
    spellcheck: "false",
    autocomplete: "off",
    oninput: () => edit((/^[0-9a-f]{6}$/i.test(hex.value) ? `#${hex.value}` : hex.value).trim()),
    onblur: () => {
      const { settings } = session.state;
      setValue(hex, settings ? read(settings).toUpperCase() : "");
    },
  });
  const picker = el("input", {
    class: "swatch-picker",
    type: "color",
    "aria-label": label,
    oninput: () => edit(picker.value.toUpperCase()),
  });
  const error = errorFor(setting, hex);
  const node = el(
    "div",
    {},
    el(
      "div",
      { class: "row" },
      el("label", { for: setting }, label),
      el("div", { class: "colour-field" }, picker, hex),
    ),
    error.node,
  );
  return {
    node,
    update(state: SessionState) {
      if (!state.settings) return;
      const colour = read(state.settings);
      setValue(hex, colour.toUpperCase());
      if (/^#[0-9a-f]{6}$/i.test(colour)) setValue(picker, colour.toLowerCase());
      error.update(state.error);
    },
  };
}

/** The brand colour, then the other four slots. */
export const brandColours: MakeSection = (session) => {
  const fields = [
    colourField(
      "brandColour",
      copy.brandColour,
      (settings) => settings.brandColour,
      (brandColour) => session.edit({ brandColour }),
      session,
    ),
    ...OTHER_SLOTS.map((slot) =>
      colourField(
        `slotColours.${slot}`,
        copy.slotColours[slot],
        (settings) => settings.slotColours[slot],
        (colour) => {
          const { settings } = session.state;
          if (settings) session.edit({ slotColours: { ...settings.slotColours, [slot]: colour } });
        },
        session,
      ),
    ),
  ];
  return {
    node: el("section", { class: "section stack" }, ...fields.map((field) => field.node)),
    update: (state) => fields.forEach((field) => field.update(state)),
  };
};
