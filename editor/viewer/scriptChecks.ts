/**
 * The check before export of the mod's scripts (accepted by the user on 2026-12-22): a script may still name an element
 * its author has removed since. The export leaves that event or action out, so the script never starts, or does less
 * than it says; Export's Checks says it, with the other warnings (editor/viewer/exportChecks.ts). It is read from the mod, not
 * from its package, where nothing of it is left: the window and the AI's file mode add it to the package's checks.
 */

import type { ExportCheck } from "./exportCheckTypes.ts";
import type { ModPlacement } from "./modDocument.ts";
import { isScriptBlock, scriptOf, writtenActions, writtenEvents } from "./scriptBlock.ts";

/** The scripts that wait for, or act on, elements that are no longer in the mod (a card without a choice yet is not one). */
export function scriptChecks(placements: readonly Pick<ModPlacement, "id" | "label" | "assetKey" | "script">[]): ExportCheck[] {
  const present = new Set(placements.map((placement) => placement.id));
  const goneAmong = (targets: readonly string[]): number => new Set(targets.filter((target) => target !== "" && !present.has(target))).size;
  return placements.filter(isScriptBlock).flatMap((placement): ExportCheck[] => {
    const script = scriptOf(placement);
    const events = goneAmong(writtenEvents(script).flatMap((event) => (event.kind === "rule" ? [] : [event.target])));
    const actions = goneAmong(writtenActions(script).map((action) => action.target));
    return events + actions === 0 ? [] : [{ kind: "goneTargets", level: "warning", id: placement.id, label: placement.label, events, actions }];
  });
}
