import type { ToPanel } from "../plugin/messages";
import { createSession } from "./session";
import { mountPanel } from "./view";

let refresh = () => {};
const session = createSession(
  (message) => parent.postMessage({ pluginMessage: message }, "*"),
  () => refresh(),
);
refresh = mountPanel(session);

window.addEventListener("message", (event: MessageEvent<{ pluginMessage?: ToPanel }>) => {
  const message = event.data?.pluginMessage;
  if (message) session.receive(message);
});
session.start();
