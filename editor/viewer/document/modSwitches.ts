/**
 * Adds a switch to a mod.
 */

import { type ModDocument, SWITCH_NAME_MAX } from "./modDocument.ts";
import { freeId } from "./placementList.ts";

/** The mod with one more switch, and the id of the switch. Without a name, the switch has its id as a name. */
export function withSwitch(document: ModDocument, name: string): { document: ModDocument; id: string } {
  const id = freeId("s", document.switches);
  const kept = name.trim().slice(0, SWITCH_NAME_MAX) || id;
  return { document: { ...document, switches: [...document.switches, { id, name: kept, saved: true }] }, id };
}
