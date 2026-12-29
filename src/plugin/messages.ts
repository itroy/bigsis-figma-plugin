import type { Settings } from "../generator";
import type { RelinkPlan, RelinkResult } from "../relink/relink";
import type { SyncResult } from "../sync/apply";
import type { FilePlan } from "../sync/file";

export type ToPlugin =
  | { type: "ready" }
  | { type: "preview"; id: number; settings: Settings }
  /** `id` is the preview the designer has seen. */
  | { type: "apply"; id: number }
  /** Sent when the relink tab opens and closes. */
  | { type: "watch-links"; on: boolean }
  /** `id` is the relink preview the designer has seen. */
  | { type: "relink"; id: number };

export type Preview = {
  plan: FilePlan;
  /** The settings differ from the ones saved in the file. */
  unsaved: boolean;
};

export type ToPanel =
  | { type: "init"; settings: Settings }
  /** Every font family available in Figma, in alphabetical order. */
  | { type: "fonts"; families: string[] }
  | ({ type: "preview"; id: number } & Preview)
  /** `plan` is made after applying, so it shows what is left. */
  | ({ type: "applied"; id: number } & Preview & Pick<SyncResult, "skippedModes" | "failures">)
  /** `id` is the request that failed. `retry` is what is left after a failed Apply. */
  | { type: "error"; id?: number; message: string; retry?: Preview }
  /** `changed` means the press was held back, because the layers had changed. */
  | { type: "links"; id: number; plan: RelinkPlan; changed: boolean }
  /** `plan` is made after relinking, so it shows what is left. */
  | { type: "relinked"; id: number; plan: RelinkPlan; result: RelinkResult }
  | { type: "relink-error"; message: string };
