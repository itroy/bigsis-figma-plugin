import { generate, type Settings } from "../generator";
import { applySync } from "../sync/apply";
import { desiredCollections } from "../sync/desired";
import { planSync, type SyncPlan, type VariablesPort } from "../sync/plan";
import type { ToPanel, ToPlugin } from "./messages";
import { loadSettings, saveSettings, type DataHost } from "./storage";

/** The parts of Figma the plugin uses, passed in so tests can stand in for them. */
export type Host = {
  variables: VariablesPort;
  root: DataHost;
  post: (message: ToPanel) => void;
  commitUndo: () => void;
};

export function createController(host: Host): { receive: (message: ToPlugin) => Promise<void> } {
  let preview: { id: number; settings: Settings; plan: SyncPlan } | undefined;

  const planFor = (settings: Settings) =>
    planSync(host.variables, desiredCollections(generate(settings)));

  async function handle(message: ToPlugin): Promise<void> {
    if (message.type === "ready") {
      host.post({ type: "init", settings: loadSettings(host.root) });
      return;
    }
    if (message.type === "preview") {
      const { id, settings } = message;
      preview = undefined;
      const plan = await planFor(settings);
      preview = { id, settings, plan };
      host.post({ type: "preview", id, plan });
      return;
    }

    // Only what the designer has seen can be applied.
    if (preview?.id !== message.id) return;
    const { id, settings } = preview;
    const plan = await planFor(settings);
    if (JSON.stringify(plan) !== JSON.stringify(preview.plan)) {
      preview = { id, settings, plan };
      host.post({ type: "preview", id, plan });
      return;
    }
    const { skippedModes, failures } = await applySync(
      host.variables,
      desiredCollections(generate(settings)),
    );
    saveSettings(host.root, settings);
    host.commitUndo();
    preview = { id, settings, plan: await planFor(settings) };
    host.post({ type: "applied", id, plan: preview.plan, skippedModes, failures });
  }

  // One message at a time, so a preview never reads a half-applied file.
  let queue = Promise.resolve();
  return {
    receive(message) {
      queue = queue
        .then(() => handle(message))
        .catch((error: unknown) => {
          host.post({ type: "error", message: error instanceof Error ? error.message : String(error) });
        });
      return queue;
    },
  };
}
