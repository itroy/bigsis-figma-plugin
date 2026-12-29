import type { FilePlan } from "../../sync/file";
import type { VariableChange, VariableRef } from "../../sync/plan";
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

function changedRows(change: VariableChange, showMode: boolean): HTMLElement[] {
  const { name, renamedFrom, values, details } = change;
  const rename = renamedFrom ? [{ mode: "", before: renamedFrom, after: name }] : [];
  const rows = [...rename, ...values].map(({ mode, before, after }) =>
    el(
      "li",
      { class: "change" },
      variableName(name),
      el(
        "span",
        { class: "diff" },
        showMode && mode ? el("em", {}, mode) : undefined,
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

function contents(plan: FilePlan): HTMLElement[] {
  const multiMode = (collection: string) => collection === "Semantic" || collection === "Grid";
  const changed = plan.changed.flatMap((change) => changedRows(change, multiMode(change.collection)));
  const { textStyles } = plan;
  const changedStyles = textStyles.changed.map(({ name, renamedFrom, fields }) => {
    const details = fields.map((field) => copy.textStyleFields[field]).join(", ");
    const rename = renamedFrom && [
      valueText(renamedFrom),
      el("span", { class: "arrow" }, "→"),
      valueText(details ? `${name}, ${details}` : name),
    ];
    return el(
      "li",
      { class: "change" },
      variableName(name),
      el("span", { class: "diff" }, ...(rename || [details])),
    );
  });
  const reordered = textStyles.reordered.map((folder) =>
    el(
      "li",
      { class: "change" },
      variableName(folder || copy.textStyles),
      el("span", { class: "diff" }, copy.styleOrder),
    ),
  );
  const changes = [...changed, ...changedStyles, ...reordered];
  const created = [
    ...plan.newModes.map(({ collection, mode }) => ({
      collection: copy.newModes,
      name: `${collection}/${mode}`,
    })),
    ...textStyles.created.map((name) => ({ collection: copy.textStyles, name })),
    ...plan.created,
  ];
  const conflicts = (wanted: "type" | "alias") =>
    plan.conflicts
      .filter(({ reason }) => reason === wanted)
      .map(({ name }) => el("li", { class: "change" }, variableName(name)));
  return [
    group(copy.valuesChange(changes.length), changes, true),
    group(copy.new(created.length), byCollection(created), true),
    group(copy.noLongerUsed(plan.unused.length), byCollection(plan.unused), true),
    group(copy.conflicts, conflicts("type"), true),
    group(copy.aliasConflicts, conflicts("alias"), true),
  ].filter((node) => node !== undefined);
}

/** The full change preview, opened from the footer. */
export const changeList: MakeSection = () => {
  const body = el("div", { class: "sheet-body" });
  const node = el("div", { class: "sheet", id: "changes", role: "region", "aria-label": copy.changePreview }, body);
  let shown: FilePlan | undefined;
  return {
    node,
    update({ plan }) {
      if (!plan || plan === shown) return;
      shown = plan;
      body.replaceChildren(...contents(plan));
    },
  };
};
