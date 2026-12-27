/**
 * What an event or an action of a script can name: the lists that the menus of the scripts show.
 */

import { bakedLeads } from "../bake/bakedGroups.ts";
import type { ModDocument, ModPlacement } from "../document/modDocument.ts";
import type { AssetOfPlacement } from "../export/exportTypes.ts";
import { scriptTargetOf } from "../export/scriptedMod.ts";
import { SCRIPT_WANTED, type ScriptTargetKind } from "../export/scripts/scriptTarget.ts";
import { inShownOrder } from "../lists/elementOrder.ts";
import { isScriptBlock } from "./scriptBlock.ts";
import type { ScriptActionKind, ScriptEventKind, ScriptRule } from "./scriptTypes.ts";

/** An element, a script or a rule, and the name that the user reads. */
export type ScriptChoice = readonly [id: string, name: string];

/**
 * The elements that a script can use as one of these kinds. Blocks that are baked together are one choice, with the
 * name of their group.
 */
export function elementChoices(document: ModDocument, assetOf: AssetOfPlacement, kinds: readonly ScriptTargetKind[]): ScriptChoice[] {
  const leads = bakedLeads(document.placements);
  const groupNames = new Map<string, string>();
  const offered = document.placements.filter(({ id }) => {
    const target = scriptTargetOf(document, assetOf, id);
    const lead = leads.get(id) ?? id;
    if (target === null || !kinds.includes(target.kind) || lead !== id) {
      return false;
    }
    if (leads.has(id)) {
      groupNames.set(id, target.label);
    }
    return true;
  });
  return inShownOrder(document, assetOf, offered, ({ id }) => groupNames.get(id)).map(({ id, label }) => [id, groupNames.get(id) ?? label]);
}

/** The other scripts of the mod, that this one can wait for. */
export function otherScriptChoices(document: ModDocument, assetOf: AssetOfPlacement, scriptId: string): ScriptChoice[] {
  const others = document.placements.filter((placement: ModPlacement) => isScriptBlock(placement) && placement.id !== scriptId);
  return inShownOrder(document, assetOf, others).map(({ id, label }) => [id, label]);
}

/** Where the event or the action is. */
export interface ChoicePlace {
  readonly scriptId: string;
  /** The rules that an event can wait for: those of the script, without the one that has the event. */
  readonly otherRules: readonly Pick<ScriptRule, "id">[];
}

/** What an event or an action of this kind can name. Nothing for "bananas": it counts them. */
export function scriptChoices(
  document: ModDocument,
  assetOf: AssetOfPlacement,
  { scriptId, otherRules }: ChoicePlace,
  kind: ScriptEventKind | ScriptActionKind,
  ruleName: (id: string) => string = (id) => `Rule ${id}`,
): ScriptChoice[] {
  switch (kind) {
    case "rule":
      return otherRules.map(({ id }) => [id, ruleName(id)]);
    case "script":
      return otherScriptChoices(document, assetOf, scriptId);
    case "bananas":
      return [];
    default:
      return elementChoices(document, assetOf, SCRIPT_WANTED[kind]);
  }
}
