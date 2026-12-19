import { copy } from "../copy";
import { el, setValue } from "../dom";
import { errorFor } from "../field";
import type { MakeSection } from "../section";

const ROLES = ["display", "body", "mono"] as const;

export const fonts: MakeSection = (session) => {
  const fields = ROLES.map((role) => {
    const id = `font-${role}`;
    const input = el("input", {
      id,
      class: "input",
      type: "text",
      spellcheck: "false",
      autocomplete: "off",
      oninput: () => {
        const { settings } = session.state;
        if (settings) session.edit({ fonts: { ...settings.fonts, [role]: input.value } });
      },
    });
    const error = errorFor(`fonts.${role}`, input);
    const node = el(
      "div",
      {},
      el("div", { class: "row" }, el("label", { for: id }, copy.fonts[role]), input),
      error.node,
    );
    return { role, input, error, node };
  });
  return {
    node: el("section", { class: "section stack" }, ...fields.map((field) => field.node)),
    update(state) {
      for (const { role, input, error } of fields) {
        if (state.settings) setValue(input, state.settings.fonts[role]);
        error.update(state.error);
      }
    },
  };
};
