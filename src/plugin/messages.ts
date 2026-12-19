import type { Settings } from "../generator";
import type { SyncResult } from "../sync/apply";
import type { FilePlan } from "../sync/file";

export type ToPlugin =
  | { type: "ready" }
  | { type: "preview"; id: number; settings: Settings }
  /** `id` is the preview the designer has seen. */
  | { type: "apply"; id: number };

export type ToPanel =
  | { type: "init"; settings: Settings }
  /** Every font family available in Figma, in alphabetical order. */
  | { type: "fonts"; families: string[] }
  | { type: "preview"; id: number; plan: FilePlan }
  /** `plan` is made after applying, so it shows what is left. */
  | ({ type: "applied"; id: number; plan: FilePlan } & Pick<SyncResult, "skippedModes" | "failures">)
  | { type: "error"; message: string };
