/**
 * How the panels change the open mod.
 */

import type { ModDocument } from "../../viewer/document/modDocument.ts";
import { setModDocument } from "../window/actions.ts";
import { modState } from "./modState.ts";

/** Changes the open mod: one step of Undo. Does nothing when no mod is open. */
export function changeMod(change: (mod: ModDocument) => ModDocument): void {
  if (modState.modDocument !== null) {
    setModDocument(change(modState.modDocument));
  }
}
