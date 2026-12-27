/**
 * The lines of the mode "action": they join the elements that act on each other, through a switch or a script.
 */

import type { ModDocument, ModPlacement } from "../../viewer/document/modDocument.ts";
import { isScriptBlock, scriptOf } from "../../viewer/scripts/scriptBlock.ts";
import { scriptTargets } from "../../viewer/scripts/scriptTargets.ts";
import { switchSlotsOf } from "../../viewer/switches/slotsOfPlacement.ts";
import { type SwitchConnection, switchConnections } from "../../viewer/switches/switchConnections.ts";
import type { SwitchSlot } from "../../viewer/switches/switchSlots.ts";
import { creatorScene } from "../scene/scene3d.ts";
import { assetOfPlacement } from "./modElements.ts";

export function showActionLines(mod: ModDocument | null): void {
  creatorScene.setSwitchLines(mod === null ? [] : [...scriptLines(mod), ...switchConnections(mod, slotsOf)]);
}

/** A line goes from each element that starts a script to its block, then from the block to each element it changes. */
function scriptLines(mod: ModDocument): readonly SwitchConnection[] {
  const placeOf = new Map(mod.placements.map(({ id, position }) => [id, position]));
  return mod.placements.filter(isScriptBlock).flatMap((block) => {
    const { events, actions } = scriptTargets(scriptOf(block));
    const places = (ids: readonly string[]) => ids.map((id) => placeOf.get(id)).filter((place) => place !== undefined);
    return [...places(events).map((from) => ({ from, to: block.position })), ...places(actions).map((to) => ({ from: block.position, to }))];
  });
}

function slotsOf(placement: ModPlacement): readonly SwitchSlot[] {
  return switchSlotsOf(placement, assetOfPlacement(placement)?.element ?? null);
}
