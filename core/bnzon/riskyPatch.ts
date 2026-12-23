/**
 * Whether a patch changes what the game already has. A mod says it itself ("risky"), but a mod can come from anyone: one
 * that says nothing while it changes a map or a data file of the game is risky all the same, and asks for the risky mode.
 */

import type { BnzonPatch } from "./bnzonTypes.ts";

export function isRiskyPatch(patch: Pick<BnzonPatch, "risky" | "kind" | "operations">): boolean {
  return patch.risky || patch.kind === "map" || patch.operations.some(({ operation }) => operation === "setDataValue" || operation === "appendDataEntry");
}
