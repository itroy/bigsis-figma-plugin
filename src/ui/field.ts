import type { SettingError } from "../generator";
import { copy } from "./copy";
import { el } from "./dom";

function problem({ setting, minimum }: SettingError): string {
  if (minimum !== undefined) return copy.tooNarrow(minimum);
  if (setting === "brandColour" || setting.startsWith("slotColours.")) return copy.badColour;
  if (setting.startsWith("fonts.")) return copy.badFont;
  if (setting.startsWith("viewports.")) return copy.badWidth;
  return copy.badSetting;
}

/** Ties a message for one setting to its input. */
export function errorFor(setting: string, input: HTMLInputElement) {
  const id = `error-${setting}`;
  const node = el("p", { class: "field-error", id, role: "alert", hidden: true });
  return {
    node,
    update(error: SettingError | undefined) {
      const mine = error?.setting === setting ? error : undefined;
      node.hidden = !mine;
      node.textContent = mine ? problem(mine) : "";
      input.toggleAttribute("aria-invalid", !!mine);
      if (mine) {
        input.setAttribute("aria-invalid", "true");
        input.setAttribute("aria-describedby", id);
      } else input.removeAttribute("aria-describedby");
    },
  };
}
