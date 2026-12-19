import { el, setValue } from "../dom";
import { exactFont, searchFonts } from "../font-search";

/** Figma lists thousands of families; more than this only slows the list down. */
const SHOWN = 60;

/** A text field with a searchable list. Only a font from the list is ever picked. */
export function fontPicker(id: string, label: string, pick: (family: string) => void) {
  const listId = `${id}-list`;
  let families: readonly string[] = [];
  let chosen = "";
  let matches: string[] = [];
  let active = -1;

  const list = el("ul", {
    class: "options",
    id: listId,
    role: "listbox",
    "aria-label": label,
    hidden: true,
    // Keeps the focus in the field, so a click lands before the list closes.
    onmousedown: (event) => event.preventDefault(),
    onclick: (event) => {
      const option = (event.target as Element).closest<HTMLElement>("[role=option]");
      if (option) choose(option.textContent);
    },
  });
  const input = el("input", {
    id,
    class: "input menu",
    type: "text",
    role: "combobox",
    spellcheck: "false",
    autocomplete: "off",
    "aria-autocomplete": "list",
    "aria-controls": listId,
    "aria-expanded": "false",
    onfocus: () => input.select(),
    onclick: () => list.hidden && open(""),
    oninput: () => open(input.value),
    onblur: () => {
      const typed = exactFont(families, input.value);
      if (typed && typed !== chosen) choose(typed);
      else close();
    },
    onkeydown: (event) => onKey(event as KeyboardEvent),
  });

  function setActive(index: number): void {
    list.children[active]?.setAttribute("aria-selected", "false");
    active = index;
    const option = list.children[active];
    option?.setAttribute("aria-selected", "true");
    option?.scrollIntoView({ block: "nearest" });
    if (option) input.setAttribute("aria-activedescendant", option.id);
    else input.removeAttribute("aria-activedescendant");
  }

  function open(search: string): void {
    matches = searchFonts(families, search, SHOWN);
    // With nothing typed yet, the chosen font heads the list.
    if (!search && families.includes(chosen)) {
      matches = [chosen, ...matches.filter((family) => family !== chosen)].slice(0, SHOWN);
    }
    active = -1;
    list.replaceChildren(
      ...matches.map((family, i) => {
        const option = el("li", { id: `${listId}-${i}`, role: "option", "aria-selected": "false" }, family);
        option.classList.toggle("current", family === chosen);
        option.style.fontFamily = `${JSON.stringify(family)}, Inter, sans-serif`;
        return option;
      }),
    );
    list.hidden = matches.length === 0;
    input.setAttribute("aria-expanded", String(!list.hidden));
    if (list.hidden) return setActive(-1);
    list.scrollTop = 0;
    list.scrollIntoView({ block: "nearest" });
    setActive(0);
  }

  function close(): void {
    list.hidden = true;
    input.setAttribute("aria-expanded", "false");
    setActive(-1);
    input.value = chosen;
  }

  function choose(family: string): void {
    const changed = family !== chosen;
    chosen = family;
    close();
    // Typing again starts a new search.
    if (document.activeElement === input) input.select();
    if (changed) pick(family);
  }

  function onKey(event: KeyboardEvent): void {
    const { key } = event;
    if (key === "ArrowDown" || key === "ArrowUp") {
      event.preventDefault();
      if (list.hidden) return open("");
      const step = key === "ArrowDown" ? 1 : -1;
      setActive((active + step + matches.length) % matches.length);
    } else if (key === "Enter" && !list.hidden) {
      event.preventDefault();
      const family = matches[active];
      if (family) choose(family);
    } else if (key === "Escape" && (!list.hidden || input.value !== chosen)) {
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  }

  return {
    node: el("div", { class: "picker" }, input, list),
    input,
    update(family: string, available: readonly string[] | undefined) {
      chosen = family;
      families = available ?? [];
      input.disabled = !available;
      if (list.hidden) setValue(input, family);
    },
  };
}
