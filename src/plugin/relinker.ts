import { scan, type RelinkPort } from "../relink/relink";
import type { ToPanel } from "./messages";

type Host = RelinkPort & { post: (message: ToPanel) => void; commitUndo: () => void };

/** The relink tab's side of the plugin: previews the links and moves them. */
export function createRelinker(host: Host) {
  let watching = false;
  let latest = 0;
  let seen: { id: number; fingerprint: string } | undefined;
  /** Goes up with every reason to look again, so an outdated scan can stop. */
  let reason = 0;

  async function look(stopped?: () => boolean) {
    seen = undefined;
    const found = await scan(host, stopped);
    if (!found) return undefined;
    seen = { id: ++latest, fingerprint: found.fingerprint };
    return { ...found, id: latest };
  }

  return {
    isWatching: () => watching,
    /** Takes effect at once, so scans already waiting are dropped. */
    watch(on: boolean): void {
      watching = on;
      reason++;
    },
    outdate: () => void reason++,
    async preview(): Promise<void> {
      const mine = reason;
      const stopped = () => !watching || reason !== mine;
      if (stopped()) return;
      const found = await look(stopped);
      if (found && watching) {
        host.post({ type: "links", id: found.id, plan: found.plan, changed: false });
      }
    },
    async relink(id: number): Promise<void> {
      // Only what the designer has seen can be relinked.
      if (seen?.id !== id) return;
      const { fingerprint } = seen;
      const now = (await look())!;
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
      const after = (await look())!;
      host.post({ type: "relinked", id: after.id, plan: after.plan, result });
    },
  };
}
