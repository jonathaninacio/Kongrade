/**
 * The mods that change a part of a map of the game.
 */

import { withoutUndefined } from "../../../core/objects.ts";
import type { GameLayerDocument, ModDocument } from "./modDocument.ts";

/** True for a mod that changes a map of the game itself. Its patch then says that it is risky. */
export function isRiskyDocument(document: ModDocument): boolean {
  return document.kind === "gameLayer";
}

/** The scenarios that have the mod. The first one is the scenario that the user opened. */
export function gameLayerScenarios({ scenario, alsoIn = [] }: GameLayerDocument): readonly number[] {
  return [scenario, ...alsoIn];
}

/** The mod in the scenario that the user opened, and in these ones. */
export function withOtherScenarios(document: GameLayerDocument, others: readonly number[]): GameLayerDocument {
  const alsoIn = [...new Set(others)].filter((scenario) => scenario !== document.scenario).sort((first, second) => first - second);
  return withoutUndefined({ ...document, alsoIn: alsoIn.length === 0 ? undefined : alsoIn });
}
