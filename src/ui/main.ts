import type { ToPanel, ToPlugin } from "../plugin/messages";
import { createRelinkSession } from "./relink-session";
import { createSession } from "./session";
import { mountPanel } from "./view";

let refresh = () => {};
const post = (message: ToPlugin) => parent.postMessage({ pluginMessage: message }, "*");
const session = createSession(post, () => refresh());
const relink = createRelinkSession(post, () => refresh());
refresh = mountPanel(session, relink);

window.addEventListener("message", (event: MessageEvent<{ pluginMessage?: ToPanel }>) => {
  const message = event.data?.pluginMessage;
  if (!message) return;
  session.receive(message);
  relink.receive(message);
});
session.start();
