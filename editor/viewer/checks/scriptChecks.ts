/**
 * Finds the scripts that name elements which the mod no longer has.
 *
 * The export leaves these events and these actions out. So the script never starts, or it does less than it says. The
 * package has no trace of it, so this check reads the mod itself. The other checks read the package
 * (`exportChecks.ts`).
 */

import type { ModPlacement } from "../document/modDocument.ts";
import { isScriptBlock, scriptOf } from "../scripts/scriptBlock.ts";
import { writtenActions, writtenEvents } from "../scripts/scriptTargets.ts";
import type { ExportCheck } from "./exportCheckTypes.ts";

export function scriptChecks(placements: readonly Pick<ModPlacement, "id" | "label" | "assetKey" | "script">[]): ExportCheck[] {
  const present = new Set(placements.map(({ id }) => id));
  // An empty target is a choice that the user has not made yet.
  const countGone = (targets: readonly string[]): number => new Set(targets.filter((target) => target !== "" && !present.has(target))).size;
  return placements.filter(isScriptBlock).flatMap(({ id, label, script }): ExportCheck[] => {
    const read = scriptOf({ script });
    // The target of an event "rule" is a rule of the script, not an element.
    const events = countGone(writtenEvents(read).filter(({ kind }) => kind !== "rule").map(({ target }) => target));
    const actions = countGone(writtenActions(read).map(({ target }) => target));
    return events + actions === 0 ? [] : [{ kind: "goneTargets", level: "warning", id, label, events, actions }];
  });
}
