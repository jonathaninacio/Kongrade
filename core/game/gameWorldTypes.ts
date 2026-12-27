/** The maps of the game, as the editor's window lists them. `gameWorlds.ts` reads them. */

/**
 * The kinds of maps:
 *   - "layers": the main map of a layer of the game;
 *   - "challenges" and "battles": the small maps with a challenge or with enemies;
 *   - "trials": the maps where DK learns and tries a transformation;
 *   - "bonus": the bonus rooms;
 *   - "between": the way from a layer to the next one.
 */
export const MAP_KINDS = ["layers", "challenges", "trials", "battles", "bonus", "between"] as const;
export type MapKind = (typeof MAP_KINDS)[number];

/** A scenario of a map. A map can have several ones, for the different parts of the story. */
export interface WorldScenario {
  /** From 1. */
  readonly number: number;
  /** The name that the game gives to the step of the story that opens it. Null: no step opens it. */
  readonly openedBy: string | null;
  /** The number of this step in the story of the layer, from 1. */
  readonly step: number | null;
}

export interface GameWorld {
  readonly kind: MapKind;
  /** The short name of the layer, such as "Lake". For another map, it is the name of the map without "Stage". */
  readonly key: string;
  /** The name of the map, such as "LakeLevelStage". */
  readonly stage: string;
  /** The layers that lead to this map. It is empty for the main map of a layer. */
  readonly layers: readonly string[];
  /** How many steps the story of the layer has. It is 0 for a map that is not the main map of a layer. */
  readonly steps: number;
  readonly scenarios: readonly WorldScenario[];
}
