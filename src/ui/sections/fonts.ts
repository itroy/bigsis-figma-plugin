import { copy } from "../copy";
import { el } from "../dom";
import { errorFor } from "../field";
import type { MakeSection } from "../section";
import { fontPicker } from "./font-picker";

const ROLES = ["display", "body", "mono"] as const;

export const fonts: MakeSection = (session) => {
  const fields = ROLES.map((role) => {
    const id = `font-${role}`;
    const picker = fontPicker(id, copy.fonts[role], (family) => {
      const { settings } = session.state;
      if (settings) session.edit({ fonts: { ...settings.fonts, [role]: family } });
    });
    const error = errorFor(`fonts.${role}`, picker.input);
    const missing = el("p", { class: "missing", role: "status", hidden: true });
    const node = el(
      "div",
      {},
      el("div", { class: "row" }, el("label", { for: id }, copy.fonts[role]), picker.node),
      error.node,
      missing,
    );
    return { role, picker, error, missing, node };
  });
  return {
    node: el("section", { class: "section stack" }, ...fields.map((field) => field.node)),
    update({ settings, families, plan, error }) {
      if (!settings) return;
      for (const field of fields) {
        const family = settings.fonts[field.role];
        field.picker.update(family, families);
        field.error.update(error);
        // The plan may still be the one for the font chosen before.
        const styles = (plan?.textStyles.missing ?? []).filter(
          (style) => style.role === field.role && style.family === family,
        );
        field.missing.hidden = styles.length === 0;
        field.missing.replaceChildren(
          el("strong", {}, copy.missingWeights),
          ...styles.map(({ name, weight }) => el("span", {}, `${name}: ${weight}`)),
        );
      }
    },
  };
};
