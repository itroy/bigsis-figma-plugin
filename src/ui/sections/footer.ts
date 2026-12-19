import { copy } from "../copy";
import { el } from "../dom";
import type { MakeSection } from "../section";
import { countChanges, type SessionState } from "../session";

function summaryText({ plan }: SessionState): string {
  if (!plan) return "";
  const { changed, created, unused } = countChanges(plan);
  const parts = [
    changed > 0 || created + unused === 0 ? copy.valuesChange(changed) : undefined,
    created > 0 ? copy.new(created) : undefined,
    unused > 0 ? copy.noLongerUsed(unused) : undefined,
  ];
  return parts.filter(Boolean).join(", ");
}

function notice(title: string, lines: string[], tone: "warning" | "danger"): HTMLElement {
  return el(
    "div",
    { class: `notice ${tone}` },
    el("strong", {}, title),
    ...lines.map((line) => el("span", {}, line)),
  );
}

function notices({ failure, fileChanged, result }: SessionState): HTMLElement[] {
  const list: HTMLElement[] = [];
  if (failure) list.push(notice(copy.failure, [failure], "danger"));
  if (fileChanged) list.push(notice(copy.fileChanged, [], "warning"));
  if (result?.skippedModes.length) {
    const lines = result.skippedModes.map(({ collection, mode }) => `${collection}: ${mode}`);
    list.push(notice(copy.skippedModes, lines, "warning"));
  }
  if (result?.failures.length) {
    const lines = result.failures.map(({ name, message }) => `${name}: ${message}`);
    list.push(notice(copy.failures, lines, "danger"));
  }
  return list;
}

/** Always in view: what will change, and the button that does it. */
export const footer: MakeSection = (session) => {
  const messages = el("div", { class: "notices", role: "status" });
  const summary = el("span", { "aria-live": "polite" });
  const toggle = el(
    "button",
    {
      class: "summary",
      type: "button",
      "aria-controls": "changes",
      "aria-expanded": "false",
      onclick: () => {
        const open = document.body.classList.toggle("showing-changes");
        toggle.setAttribute("aria-expanded", String(open));
      },
    },
    el("span", { class: "chevron", "aria-hidden": "true" }),
    el("span", { class: "summary-text" }, el("small", {}, copy.changePreview), summary),
  );
  const apply = el("button", { class: "apply", type: "button", onclick: () => session.apply() }, copy.apply);
  const node = el("footer", { class: "footer" }, messages, el("div", { class: "bar" }, toggle, apply));
  return {
    node,
    update(state) {
      node.classList.toggle("busy", !!state.busy);
      node.classList.toggle("applied", !!state.result && !state.result.failures.length);
      summary.textContent = summaryText(state);
      const { plan } = state;
      const empty = !plan || (!Object.values(countChanges(plan)).some(Boolean) && !plan.conflicts.length);
      toggle.disabled = empty;
      if (empty) {
        document.body.classList.remove("showing-changes");
        toggle.setAttribute("aria-expanded", "false");
      }
      apply.disabled = !session.canApply();
      messages.replaceChildren(...notices(state));
    },
  };
};
