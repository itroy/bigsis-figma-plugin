import { el } from "./dom";

export function notice(title: string, lines: string[], tone: "warning" | "danger"): HTMLElement {
  return el(
    "div",
    { class: `notice ${tone}` },
    el("strong", {}, title),
    ...lines.map((line) => el("span", {}, line)),
  );
}
