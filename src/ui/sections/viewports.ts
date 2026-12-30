import { BRAND_SLOTS, GRID_MODES, type GridMode } from "../../generator";
import type { GridLayout } from "../../generator/grid";
import { copy } from "../copy";
import { el, setValue } from "../dom";
import { errorFor } from "../field";
import { presetsFor, type Preset } from "../presets";
import type { MakeSection } from "../section";
import { brandRamp } from "../tokens";

/** The grid to scale: margins at the sides, columns and gutters between them. */
function drawGrid({ viewport, columns, column, gutter, margin }: GridLayout): HTMLElement[] {
  const percent = (px: number) => `${(px / viewport) * 100}%`;
  return Array.from({ length: columns }, (_, i) => {
    const bar = el("span", { class: "grid-column" });
    bar.style.left = percent(margin + i * (column + gutter));
    bar.style.width = percent(column);
    return bar;
  });
}

const figure = (value: number, label: string) =>
  el("span", { class: "figure" }, el("b", {}, String(value)), ` ${label}`);

/** The width itself shows in the field beside the menu. */
function optionText({ width, name }: Preset, isDefault: boolean): string {
  const text = name ?? String(width);
  return isDefault ? `${text} (${copy.default})` : text;
}

export const viewports: MakeSection = (session) => {
  const makeRow = (mode: GridMode) => {
    const id = `viewport-${mode}`;
    const input = el("input", {
      id,
      class: "input width",
      "aria-label": `${copy.viewports[mode]} – ${copy.customWidth}`,
      type: "text",
      inputmode: "numeric",
      maxlength: 5,
      autocomplete: "off",
      oninput: () => {
        const { settings } = session.state;
        const width = /^\d+$/.test(input.value.trim()) ? Number(input.value) : NaN;
        if (settings) session.edit({ viewports: { ...settings.viewports, [mode]: width } });
      },
    });
    const presets = presetsFor(mode);
    const menu = el(
      "select",
      {
        id: `preset-${mode}`,
        class: "input menu",
        onchange: () => {
          const { settings } = session.state;
          if (menu.value === "") {
            input.focus();
            input.select();
          } else if (settings) {
            session.edit({ viewports: { ...settings.viewports, [mode]: Number(menu.value) } });
          }
        },
      },
      ...presets.map((preset, i) =>
        el("option", { value: preset.width }, optionText(preset, i === 0)),
      ),
      el("option", { value: "" }, copy.customWidth),
    );
    const error = errorFor(`viewports.${mode}`, input);
    const grid = el("div", { class: "grid", "aria-hidden": "true" });
    const figures = el("p", { class: "figures" });
    const fallback = el("p", { class: "fallback" });
    const node = el(
      "div",
      { class: "viewport" },
      el("div", { class: "row" }, el("label", { for: menu.id }, copy.viewports[mode]), el("div", { class: "sizes" }, menu, input)),
      error.node,
      grid,
      figures,
      fallback,
    );
    return { mode, presets, menu, input, error, grid, figures, fallback, node };
  };
  const rows = GRID_MODES.map(makeRow);

  const colours = BRAND_SLOTS.map((slot) => {
    const label = slot === "primary" ? copy.brandColour : copy.slotColours[slot];
    const input = el("input", {
      type: "radio",
      name: "grid-colour",
      "aria-label": label,
      onchange: () => session.show({ grid: slot }),
    });
    const swatch = el("span", {});
    return { slot, input, swatch, node: el("label", { class: "grid-colour", title: label }, input, swatch) };
  });
  const chooser = el(
    "div",
    { class: "row", role: "radiogroup", "aria-label": copy.gridColour },
    el("span", { class: "label" }, copy.gridColour),
    el("div", { class: "grid-colours" }, ...colours.map((colour) => colour.node)),
  );
  const node = el("section", { class: "section stack loose" }, chooser, ...rows.map((row) => row.node));

  return {
    node,
    update({ settings, output, error, look }) {
      if (!settings) return;
      for (const { slot, input, swatch } of colours) {
        input.checked = look.grid === slot;
        if (output) swatch.style.background = output.brandColours[slot];
      }
      const column = output && brandRamp(output, look.grid).find(({ step }) => step === "400");
      if (column) node.style.setProperty("--grid-colour", column.hex);
      for (const row of rows) {
        const width = settings.viewports[row.mode];
        setValue(row.input, Number.isNaN(width) ? "" : String(width));
        row.menu.value = row.presets.some((preset) => preset.width === width) ? String(width) : "";
        row.error.update(error);
        if (!output) continue;
        const layout = output.layouts[row.mode];
        row.grid.replaceChildren(...drawGrid(layout));
        row.figures.replaceChildren(
          figure(layout.column, copy.columnWidth),
          figure(layout.margin, copy.margin),
        );
        const fractions = output.fallbacks
          .filter(({ mode }) => mode === row.mode)
          .map(({ fraction }) => fraction);
        row.fallback.hidden = fractions.length === 0;
        row.fallback.textContent = `${fractions.join(", ")} → ${copy.fullWidth}`;
      }
    },
  };
};
