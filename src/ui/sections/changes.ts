import type { SyncPlan, VariableChange, VariableRef } from "../../sync/plan";
import { copy } from "../copy";
import { el } from "../dom";
import type { MakeSection } from "../section";

function variableName(name: string): HTMLElement {
  const cut = name.lastIndexOf("/") + 1;
  return el("span", { class: "name", title: name }, el("i", {}, name.slice(0, cut)), name.slice(cut));
}

function valueText(value: string): HTMLElement {
  const node = el("span", { class: "value" });
  if (/^#[0-9A-F]{6,8}$/.test(value)) {
    const dot = el("span", { class: "dot" });
    dot.style.background = value;
    node.append(dot);
  }
  node.append(value || "–");
  return node;
}

function changedRows({ name, values, details }: VariableChange, showMode: boolean): HTMLElement[] {
  const rows = values.map(({ mode, before, after }) =>
    el(
      "li",
      { class: "change" },
      variableName(name),
      el(
        "span",
        { class: "diff" },
        showMode ? el("em", {}, mode) : undefined,
        valueText(before),
        el("span", { class: "arrow" }, "→"),
        valueText(after),
      ),
    ),
  );
  const extra = details.map((detail) =>
    el("li", { class: "change" }, variableName(name), el("span", { class: "diff" }, copy[detail])),
  );
  return [...rows, ...extra];
}

function group(title: string, rows: HTMLElement[], open = false): HTMLElement | undefined {
  if (rows.length === 0) return undefined;
  return el("details", { class: "group", open }, el("summary", {}, title), el("ul", {}, ...rows));
}

/** One group per collection, since a first Apply creates hundreds. */
function byCollection(refs: VariableRef[]): HTMLElement[] {
  const names = [...new Set(refs.map(({ collection }) => collection))];
  return names.map((collection) => {
    const rows = refs.filter((ref) => ref.collection === collection);
    const list = rows.map(({ name }) => el("li", { class: "change" }, variableName(name)));
    return el("li", {}, group(`${collection} (${rows.length})`, list));
  });
}

function contents(plan: SyncPlan): HTMLElement[] {
  const multiMode = (collection: string) => collection === "Semantic" || collection === "Grid";
  const changed = plan.changed.flatMap((change) => changedRows(change, multiMode(change.collection)));
  const modes = plan.newModes.map(({ collection, mode }) =>
    el("li", { class: "change" }, variableName(`${collection}/${mode}`)),
  );
  const conflicts = plan.conflicts.map(({ name }) => el("li", { class: "change" }, variableName(name)));
  return [
    group(copy.valuesChange(changed.length), changed, true),
    group(copy.new(plan.created.length), byCollection(plan.created), true),
    group(copy.newModes, modes, true),
    group(copy.noLongerUsed(plan.unused.length), byCollection(plan.unused), true),
    group(copy.conflicts, conflicts, true),
  ].filter((node) => node !== undefined);
}

/** The full change preview, opened from the footer. */
export const changeList: MakeSection = () => {
  const body = el("div", { class: "sheet-body" });
  const node = el("div", { class: "sheet", id: "changes", role: "region", "aria-label": copy.changePreview }, body);
  let shown: SyncPlan | undefined;
  return {
    node,
    update({ plan }) {
      if (!plan || plan === shown) return;
      shown = plan;
      body.replaceChildren(...contents(plan));
    },
  };
};
