import { copy } from "./copy";
import { el } from "./dom";
import type { RelinkSession } from "./relink-session";
import type { Session } from "./session";
import { baselineUnit } from "./sections/baseline";
import { brandColours, header } from "./sections/brand";
import { changeList } from "./sections/changes";
import { fonts } from "./sections/fonts";
import { footer } from "./sections/footer";
import { relinkTab } from "./sections/relink";
import { specimen } from "./sections/specimen";
import { viewports } from "./sections/viewports";

function makeTabs(relink: RelinkSession) {
  const tab = (id: string, label: string, choose: () => void) =>
    el("button", { class: "tab", type: "button", role: "tab", "aria-controls": id, onclick: choose }, label);
  const tabs = [
    tab("settings", copy.settingsTab, () => relink.close()),
    tab("relink", copy.relink, () => relink.open()),
  ];
  const node = el(
    "div",
    {
      class: "tabs",
      role: "tablist",
      onkeydown: (event) => {
        if (!["ArrowLeft", "ArrowRight"].includes((event as KeyboardEvent).key)) return;
        const other = tabs[relink.state.open ? 0 : 1]!;
        other.click();
        other.focus();
      },
    },
    ...tabs,
  );
  const update = () => {
    tabs.forEach((button, i) => {
      const chosen = relink.state.open === (i === 1);
      button.setAttribute("aria-selected", String(chosen));
      button.tabIndex = chosen ? 0 : -1;
    });
    document.body.classList.toggle("relinking", relink.state.open);
  };
  return { node, update };
}

/** Puts the panel on the page and returns the function that refreshes it. */
export function mountPanel(session: Session, relink: RelinkSession): () => void {
  const tabs = makeTabs(relink);
  const title = header(session);
  const settings = [brandColours, baselineUnit, fonts, specimen, viewports].map((make) => make(session));
  const changes = changeList(session);
  const actions = footer(session);
  const links = relinkTab(relink);
  document.body.append(
    tabs.node,
    el("main", { id: "settings" }, title.node, ...settings.map((section) => section.node)),
    changes.node,
    actions.node,
    ...links.nodes,
  );
  const sections = [title, ...settings, changes, actions];
  const update = () => {
    document.body.classList.toggle("loading", !session.state.settings);
    for (const section of sections) section.update(session.state);
    tabs.update();
    links.update();
  };
  update();
  return update;
}
