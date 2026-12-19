import { scan, type RelinkPort } from "../relink/relink";
import type { ToPanel } from "./messages";

type Host = RelinkPort & { post: (message: ToPanel) => void; commitUndo: () => void };

/** The relink tab's side of the plugin: previews the links and moves them. */
export function createRelinker(host: Host) {
  let watching = false;
  let latest = 0;
  let seen: { id: number; fingerprint: string } | undefined;

  async function look() {
    seen = undefined;
    const found = await scan(host);
    seen = { id: ++latest, fingerprint: found.fingerprint };
    return { ...found, id: latest };
  }

  async function preview(): Promise<void> {
    if (!watching) return;
    const { id, plan } = await look();
    host.post({ type: "links", id, plan, changed: false });
  }

  return {
    preview,
    isWatching: () => watching,
    async watch(on: boolean): Promise<void> {
      watching = on;
      await preview();
    },
    async relink(id: number): Promise<void> {
      // Only what the designer has seen can be relinked.
      if (seen?.id !== id) return;
      const { fingerprint } = seen;
      const now = await look();
      if (now.fingerprint !== fingerprint) {
        host.post({ type: "links", id: now.id, plan: now.plan, changed: true });
        return;
      }
      let result;
      try {
        result = await now.move();
      } finally {
        host.commitUndo();
      }
      const after = await look();
      host.post({ type: "relinked", id: after.id, plan: after.plan, result });
    },
  };
}
