import type { RelinkPlan } from "../../relink/relink";
import { copy } from "../copy";
import { el } from "../dom";
import { notice } from "../notice";
import { countLinks, type RelinkSession, type RelinkState } from "../relink-session";

const KINDS = ["variables", "textStyles", "modes"] as const;
/** A page can hold thousands of copies; the count says how many there are. */
const SHOWN = 200;

function group(title: string, rows: { name: string; count: number }[]): HTMLElement | undefined {
  if (!rows.length) return undefined;
  const items = rows.slice(0, SHOWN).map(({ name, count }) =>
    el(
      "li",
      { class: "change" },
      el("span", { class: "name", title: name }, name),
      count > 1 ? el("span", { class: "diff" }, String(count)) : undefined,
    ),
  );
  if (rows.length > SHOWN) items.push(el("li", { class: "change" }, "…"));
  return el("details", { class: "group", open: true }, el("summary", {}, title), el("ul", {}, ...items));
}

/** Layers with one name, such as twenty copies of a button, share a row. */
function tally(names: string[]): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
  return [...counts].map(([name, count]) => ({ name, count }));
}

function contents(plan: RelinkPlan): HTMLElement[] {
  const total = (list: { count: number }[]) => list.reduce((sum, { count }) => sum + count, 0);
  const [left, stuck] = [total(plan.unmatched), total(plan.stuck)];
  const tiles = KINDS.map((kind) =>
    el(
      "div",
      { class: `tile${plan[kind] ? "" : " none"}` },
      el("b", {}, String(plan[kind])),
      el("span", {}, copy.linkKinds[kind]),
    ),
  );
  return [
    el("div", { class: "tiles" }, ...tiles),
    plan.elsewhere ? el("p", { class: "aside" }, copy.copiesElsewhere(plan.elsewhere)) : undefined,
    group(copy.noMatch(left), plan.unmatched),
    group(copy.stuckLinks(stuck), plan.stuck),
    group(copy.componentCopies(plan.copies.length), tally(plan.copies)),
  ].filter((node) => node !== undefined);
}

function notices({ failure, changed, plan, failures = [] }: RelinkState): HTMLElement[] {
  return [
    failure ? notice(copy.failure, [failure], "danger") : undefined,
    changed ? notice(copy.layersChanged, [], "warning") : undefined,
    plan && !plan.ready ? notice(copy.applyFirst, [], "warning") : undefined,
    failures.length
      ? notice(copy.relinkFailures, failures.map(({ layer, message }) => `${layer}: ${message}`), "danger")
      : undefined,
  ].filter((node) => node !== undefined);
}

/** The second tab: frames pasted from another file, and the button that relinks them. */
export function relinkTab(session: RelinkSession): { nodes: HTMLElement[]; update: () => void } {
  const body = el("section", { class: "links", id: "relink", role: "tabpanel", "aria-label": copy.relink });
  const messages = el("div", { class: "notices", role: "status" });
  const scope = el("small", {});
  const summary = el("span", { "aria-live": "polite" });
  const button = el("button", { class: "apply", type: "button", onclick: () => session.relink() }, copy.relink);
  const bar = el("div", { class: "bar" }, el("div", { class: "summary-text grow" }, scope, summary), button);
  const footer = el("footer", { class: "footer links-footer" }, messages, bar);
  let shown: RelinkPlan | undefined;
  return {
    nodes: [body, footer],
    update() {
      const { state } = session;
      const { plan, result, busy } = state;
      footer.classList.toggle("busy", !!busy);
      footer.classList.toggle("applied", !!result && !result.failures.length);
      button.disabled = !session.canRelink();
      messages.replaceChildren(...notices(state));
      if (plan) {
        scope.textContent = plan.selected ? copy.selected(plan.selected) : copy.wholePage;
        summary.textContent = result ? copy.linksMoved(result.moved) : copy.linksWillMove(countLinks(plan));
      }
      if (plan !== shown) body.replaceChildren(...(plan ? contents(plan) : []));
      shown = plan;
    },
  };
}
