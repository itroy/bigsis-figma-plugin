import type { Settings } from "../generator";
import type { SyncResult } from "../sync/apply";
import type { SyncPlan } from "../sync/plan";

export type ToPlugin =
  | { type: "ready" }
  | { type: "preview"; id: number; settings: Settings }
  /** `id` is the preview the designer has seen. */
  | { type: "apply"; id: number };

export type ToPanel =
  | { type: "init"; settings: Settings }
  | { type: "preview"; id: number; plan: SyncPlan }
  /** `plan` is made after applying, so it shows what is left. */
  | ({ type: "applied"; id: number; plan: SyncPlan } & Pick<SyncResult, "skippedModes" | "failures">)
  | { type: "error"; message: string };
