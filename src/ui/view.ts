import { el } from "./dom";
import type { Session } from "./session";
import { baselineUnit } from "./sections/baseline";
import { brandColour, header } from "./sections/brand";
import { changeList } from "./sections/changes";
import { fonts } from "./sections/fonts";
import { footer } from "./sections/footer";
import { specimen } from "./sections/specimen";
import { viewports } from "./sections/viewports";

/** Puts the panel on the page and returns the function that refreshes it. */
export function mountPanel(session: Session): () => void {
  const title = header(session);
  const settings = [brandColour, baselineUnit, fonts, specimen, viewports].map((make) => make(session));
  const changes = changeList(session);
  const actions = footer(session);
  document.body.append(
    el("main", {}, title.node, ...settings.map((section) => section.node)),
    changes.node,
    actions.node,
  );
  const sections = [title, ...settings, changes, actions];
  const update = () => {
    document.body.classList.toggle("loading", !session.state.settings);
    for (const section of sections) section.update(session.state);
  };
  update();
  return update;
}
