/**
 * Whether a patch changes what the game already has.
 * A mod says it itself with "risky". But a mod can come from anyone, so this file also looks at what the patch does. A
 * mod that changes a map or a file of the game needs the risky mode, even when it does not say it.
 */

import type { BnzonPatch } from "./patchTypes.ts";

export function isRiskyPatch(patch: Pick<BnzonPatch, "risky" | "kind" | "operations">): boolean {
  return patch.risky || patch.kind === "map" || patch.operations.some(({ operation }) => operation === "setDataValue" || operation === "appendDataEntry");
}
